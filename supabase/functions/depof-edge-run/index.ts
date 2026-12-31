// depof-edge-run: ejecuta las Edge Functions que crean los usuarios de Depof.
// URL pública: /functions/v1/depof-edge-run/<spaceId>/<nombre>[/ruta]?query
// Solo ejecuta la versión DESPLEGADA. El código corre aislado en QuickJS (sandbox.ts):
// nunca ve Deno.env ni la clave maestra; solo recibe los Edge Secrets de su espacio.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { runSandbox, type HostFetch } from "./sandbox.ts";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "x-depof-logs, x-depof-ms",
};
const MAX_BODY = 1024 * 1024;

function isPrivateV4(ip: string) {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

// LOVABLE_API_KEY sin valor: la función recibe un marcador y, solo al llamar a Lovable AI, se cambia por la clave real.
const LOVABLE_HOSTS = new Set(["ai.gateway.lovable.dev", "connector-gateway.lovable.dev"]);
const lovableMarker = (spaceId: string) => "depof_lovable_" + spaceId.replace(/-/g, "").slice(0, 16);
const realLovableKey = () => Deno.env.get("DEPOF_LOVABLE_API_KEY") || Deno.env.get("LOVABLE_API_KEY") || "";
const withLovableKey = (fetcher: HostFetch, marker: string): HostFetch => async (raw, init) => {
  let host = ""; try { host = new URL(raw).hostname.toLowerCase(); } catch { /* fetcher dará el error */ }
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  const usesMarker = Object.values(headers).some((v) => String(v).includes(marker));
  if (usesMarker) {
    if (!LOVABLE_HOSTS.has(host)) throw new Error("fetch: LOVABLE_API_KEY solo se puede usar con ai.gateway.lovable.dev");
    const key = realLovableKey();
    if (!key) throw new Error("fetch: LOVABLE_API_KEY todavía no está activada en el servidor de Depof");
    for (const k of Object.keys(headers)) headers[k] = String(headers[k]).split(marker).join(key);
  }
  const r = await fetcher(raw, { ...init, headers });
  const key = realLovableKey();
  return key && r.body.includes(key) ? { ...r, body: r.body.split(key).join("••••") } : r;
};

const hostFetch: HostFetch = async (raw, init) => {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("fetch: URL no válida"); }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("fetch: solo http y https");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local") || host.includes(":")) throw new Error("fetch: dirección no pública");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) { if (isPrivateV4(host)) throw new Error("fetch: dirección no pública"); }
  else {
    try { const ips = await Deno.resolveDns(host, "A"); if (ips.some(isPrivateV4)) throw new Error("x"); }
    catch (e) { if ((e as Error).message === "x") throw new Error("fetch: el dominio apunta a una red privada"); }
  }
  if (url.pathname.includes("/depof-edge-run")) throw new Error("fetch: una Edge Function no puede llamarse a sí misma");
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { method: init.method ?? "GET", headers: init.headers, body: init.body, redirect: "follow", signal: ctrl.signal });
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength > MAX_BODY) throw new Error("fetch: la respuesta supera 1 MB");
    return { status: r.status, statusText: r.statusText, headers: Object.fromEntries(r.headers), body: new TextDecoder().decode(buf), url: r.url };
  } finally { clearTimeout(t); }
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const started = Date.now();
  const u = new URL(req.url);
  const parts = u.pathname.split("/").filter(Boolean);
  const i = parts.indexOf("depof-edge-run");
  const [spaceId, name, ...rest] = parts.slice(i + 1);
  if (!spaceId || !name) return json({ error: "Usa /depof-edge-run/<spaceId>/<nombre>" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const [{ data: fn }, { data: secrets }] = await Promise.all([
    db.from("depof_edge_functions").select("deployed_code").eq("space_id", spaceId).eq("name", name).maybeSingle(),
    db.from("depof_edge_secrets").select("name, value").eq("space_id", spaceId),
  ]);
  if (!fn) return json({ error: `No existe la función «${name}» en este espacio.` }, 404);
  if (!fn.deployed_code) return json({ error: `La función «${name}» está pendiente: todavía no se ha desplegado.` }, 503);

  const bodyBuf = ["GET", "HEAD"].includes(req.method) ? new Uint8Array() : new Uint8Array(await req.arrayBuffer());
  if (bodyBuf.byteLength > MAX_BODY) return json({ error: "El cuerpo supera 1 MB." }, 413);
  const headers: Record<string, string> = {};
  for (const [k, v] of req.headers) if (!["authorization", "apikey", "cookie"].includes(k)) headers[k] = v;
  const decrypted = await Promise.all((secrets ?? []).map(async (s) => {
    const { data, error } = await db.rpc("depof_decrypt_secret", { p_value: s.value });
    if (error || typeof data !== "string") throw new Error("No se pudieron descifrar los secretos de Edge.");
    return [s.name, data] as const;
  }));
  const env: Record<string, string> = Object.fromEntries(decrypted);
  const marker = lovableMarker(spaceId);
  const autoLovable = "LOVABLE_API_KEY" in env && !env.LOVABLE_API_KEY;
  if (autoLovable) env.LOVABLE_API_KEY = marker;

  const out = await runSandbox(fn.deployed_code, {
    method: req.method, path: "/" + rest.join("/"), query: Object.fromEntries(u.searchParams), headers, body: new TextDecoder().decode(bodyBuf),
  }, env, autoLovable ? withLovableKey(hostFetch, marker) : hostFetch);

  const h = new Headers(cors);
  for (const [k, v] of Object.entries(out.headers)) { if (!/^(access-control-|set-cookie$|content-length$)/i.test(k)) { try { h.set(k, String(v)); } catch { /* ignorado */ } } }
  // Los logs nunca muestran valores de secretos.
  let logs = out.logs;
  for (const v of Object.values(env)) if (v.length >= 4) logs = logs.map((l) => l.split(v).join("••••"));
  h.set("x-depof-logs", encodeURIComponent(JSON.stringify(logs)).slice(0, 6000));
  h.set("x-depof-ms", String(Date.now() - started));
  let body = out.body;
  for (const v of Object.values(env)) if (v.length >= 4 && out.error) body = body.split(v).join("••••");
  return new Response(body, { status: out.status, headers: h });
});
