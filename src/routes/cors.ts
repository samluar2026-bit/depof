import { createFileRoute } from "@tanstack/react-router";
import { allowExternal, clientIp } from "@/lib/pollinations";

// Proxy CORS gratis de Depof: https://depof.lovable.app/cors?url=https://api.ejemplo.com/datos
// Pensado para webs estáticas sin servidor propio. Protecciones: solo http/https a puertos normales,
// nada de direcciones internas, sin cookies, 60 peticiones/min por IP y cuerpos de hasta 2 MB.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "*",
  "Access-Control-Max-Age": "86400",
};
const MAX_BODY = 2_000_000;
const MAX_RESPONSE = 15_000_000;
const DROP_REQUEST = new Set(["host", "cookie", "origin", "referer", "connection", "content-length", "accept-encoding", "x-real-ip", "true-client-ip"]);
const DROP_RESPONSE = new Set(["set-cookie", "set-cookie2", "content-encoding", "content-length", "transfer-encoding", "connection", "strict-transport-security", "content-security-policy"]);

const fail = (message: string, status: number) =>
  new Response(JSON.stringify({ error: { message, code: status, type: "depof_cors" } }), { status, headers: { ...cors, "Content-Type": "application/json" } });

function blockedHost(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan") || h === "metadata.google.internal") return true;
  if (h === "depof.lovable.app") return true; // evita bucles contra el propio proxy
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (/^\d+$/.test(h) || /^0x/i.test(h)) return true; // IPs escritas como número
  if (h.includes(":")) return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("::ffff:");
  return false;
}

async function proxy(request: Request) {
  // Si la URL de destino no se codificó (/cors?url=https://api.com/x?a=1&b=2), "b=2" llega como otro
  // parámetro de /cors: se devuelve a la URL de destino para no perderlo.
  const own = new URL(request.url).searchParams;
  let raw = own.get("url") ?? "";
  const extra = [...own.entries()].filter(([k]) => k !== "url");
  if (raw && extra.length) raw += (raw.includes("?") ? "&" : "?") + extra.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  if (!raw) return fail("Falta ?url=. Ejemplo: /cors?url=https://api.ejemplo.com/datos", 400);
  let target: URL;
  try { target = new URL(raw); } catch { return fail("La URL no es válida.", 400); }
  if (target.protocol !== "https:" && target.protocol !== "http:") return fail("Solo se permiten URLs http o https.", 400);
  if (target.port && target.port !== "80" && target.port !== "443") return fail("Solo se permiten los puertos 80 y 443.", 400);
  if (target.username || target.password) return fail("No pongas usuario ni contraseña dentro de la URL.", 400);
  if (blockedHost(target.hostname)) return fail("Esa dirección no está permitida en el proxy CORS.", 403);
  if (!allowExternal(`cors:${clientIp(request)}`, 60)) return fail("Proxy CORS gratis: máximo 60 peticiones por minuto. Espera un momento.", 429);

  const headers = new Headers();
  request.headers.forEach((value, name) => {
    const n = name.toLowerCase();
    if (DROP_REQUEST.has(n) || n.startsWith("x-forwarded") || n.startsWith("cf-") || n.startsWith("sec-")) return;
    headers.set(name, value);
  });

  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return fail("El cuerpo supera 2 MB.", 413);
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY) return fail("El cuerpo supera 2 MB.", 413);
  }

  let res: Response;
  try {
    res = await fetch(target.toString(), { method: request.method, headers, ...(body ? { body } : {}), redirect: "follow", signal: AbortSignal.timeout(30_000) });
  } catch {
    return fail("No se pudo conectar con esa web (o tardó más de 30 s).", 502);
  }
  if (Number(res.headers.get("content-length") || 0) > MAX_RESPONSE) return fail("La respuesta supera 15 MB.", 413);

  const out = new Headers(cors);
  res.headers.forEach((value, name) => {
    const n = name.toLowerCase();
    if (DROP_RESPONSE.has(n) || n.startsWith("access-control-")) return;
    out.set(name, value);
  });
  out.set("X-Depof-Cors", "1");
  return new Response(request.method === "HEAD" ? null : res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export const Route = createFileRoute("/cors")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: cors }),
      GET: ({ request }) => proxy(request),
      HEAD: ({ request }) => proxy(request),
      POST: ({ request }) => proxy(request),
      PUT: ({ request }) => proxy(request),
      PATCH: ({ request }) => proxy(request),
      DELETE: ({ request }) => proxy(request),
    },
  },
});
