import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createFileRoute } from "@tanstack/react-router";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, accept",
  "Access-Control-Expose-Headers": "content-type, content-length, cache-control, etag, last-modified",
  "Cache-Control": "no-store",
};

const MAX_REQUEST_BYTES = 1_000_000;
const MAX_RESPONSE_BYTES = 5_000_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function isPublicIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

async function validateTarget(rawUrl: string): Promise<URL> {
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    throw new Error("La URL de destino no es válida.");
  }

  if (target.protocol !== "http:" && target.protocol !== "https:") {
    throw new Error("Solo se permiten destinos HTTP y HTTPS.");
  }
  if (target.username || target.password) throw new Error("No se permiten credenciales dentro de la URL.");
  if (target.port && target.port !== "80" && target.port !== "443") {
    throw new Error("Solo se permiten los puertos web 80 y 443.");
  }

  const hostname = target.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname || hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("El destino no es una dirección pública permitida.");
  }

  const ipVersion = isIP(hostname);
  if (ipVersion === 4) {
    if (!isPublicIpv4(hostname)) throw new Error("No se permiten direcciones IP privadas o reservadas.");
  } else if (ipVersion === 6) {
    throw new Error("Las direcciones IPv6 directas no están habilitadas en este proxy.");
  } else {
    let addresses: Array<{ address: string; family: number }>;
    try {
      addresses = await lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new Error("No se pudo resolver el dominio de destino.");
    }
    if (!addresses.length || addresses.some((entry) => isIP(entry.address) !== 4 || !isPublicIpv4(entry.address))) {
      throw new Error("El dominio resuelve a una dirección no pública.");
    }
  }

  target.hash = "";
  return target;
}

async function readLimitedBody(request: Request): Promise<Uint8Array | undefined> {
  if (request.method === "GET" || request.method === "HEAD") return undefined;
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_REQUEST_BYTES) throw new Error("El cuerpo de la solicitud supera 1 MB.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_REQUEST_BYTES) throw new Error("El cuerpo de la solicitud supera 1 MB.");
  return bytes;
}

async function readLimitedResponse(response: Response): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_RESPONSE_BYTES) throw new Error("La respuesta del destino supera 5 MB.");
  if (!response.body) return new Uint8Array();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("La respuesta del destino supera 5 MB.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function proxy(request: Request): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const spaceId = incomingUrl.searchParams.get("space_id");
  const targetValue = incomingUrl.searchParams.get("url");
  if (!spaceId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(spaceId)) {
    return jsonError("Falta un space_id válido.", 400);
  }
  if (!targetValue) return jsonError("Falta el parámetro url con el destino HTTP/HTTPS.", 400);

  const method = request.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) return jsonError("Método HTTP no permitido.", 405);

  // Base OFICIAL de Depof (Lovable Cloud): aquí están los espacios reales y space_proxies.
  const db = await import("@/lib/officialDb.server")
    .then(({ getOfficialDb }) => getOfficialDb())
    .catch(() => null);
  if (!db) return jsonError("El proxy no tiene acceso a la base oficial de Depof.", 500);

  const { data: space, error: spaceError } = await db
    .from("spaces")
    .select("id")
    .eq("id", spaceId)
    .maybeSingle();
  if (spaceError) return jsonError("No se pudo validar el espacio.", 500);
  if (!space) return jsonError("El espacio no existe.", 404);

  const { data: proxyConfig, error } = await db
    .from("space_proxies" as never)
    .select("enabled")
    .eq("space_id", spaceId)
    .maybeSingle() as unknown as { data: { enabled: boolean } | null; error: { message: string } | null };

  if (error) return jsonError("No se pudo consultar la configuración del proxy.", 500);
  if (!proxyConfig?.enabled) return jsonError("Este espacio no tiene el proxy habilitado.", 403);

  let body: Uint8Array | undefined;
  try {
    body = await readLimitedBody(request);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Cuerpo no válido.", 413);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let target = await validateTarget(targetValue);
    let currentMethod = method;
    let currentBody = body;
    let upstream: Response | undefined;

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      const headers = new Headers();
      for (const name of ["accept", "content-type", "authorization"]) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
      }

      upstream = await fetch(target, {
        method: currentMethod,
        headers,
        body: currentMethod === "GET" || currentMethod === "HEAD" ? undefined : currentBody,
        redirect: "manual",
        signal: controller.signal,
      });

      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS) break;

      const nextTarget = new URL(location, target);
      await upstream.body?.cancel();
      target = await validateTarget(nextTarget.toString());

      if (upstream.status === 303 || ((upstream.status === 301 || upstream.status === 302) && currentMethod === "POST")) {
        currentMethod = "GET";
        currentBody = undefined;
      }
    }

    if (!upstream) return jsonError("No se recibió respuesta del destino.", 502);
    const noBodyStatus = method === "HEAD" || [204, 205, 304].includes(upstream.status);
    const responseBody = noBodyStatus ? new Uint8Array() : await readLimitedResponse(upstream);
    const responseHeaders = new Headers(corsHeaders);
    for (const name of ["content-type", "cache-control", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("Content-Length", String(responseBody.byteLength));

    return new Response(noBodyStatus ? null : responseBody, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error al conectar con el destino.";
    const status = message.includes("supera") ? 413 : message.includes("válida") || message.includes("permit") || message.includes("puertos") || message.includes("privadas") || message.includes("IPv6") ? 400 : 502;
    return jsonError(message, status);
  } finally {
    clearTimeout(timeout);
  }
}

export const Route = createFileRoute("/api/public/proxy")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: ({ request }) => proxy(request),
      HEAD: ({ request }) => proxy(request),
      POST: ({ request }) => proxy(request),
      PUT: ({ request }) => proxy(request),
      PATCH: ({ request }) => proxy(request),
      DELETE: ({ request }) => proxy(request),
    },
  },
});
