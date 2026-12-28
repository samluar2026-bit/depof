// SOLO servidor: núcleo del Probador de API.
import { assertPublicUrl } from "@/lib/netGuard.server";
import type { ProbeInput, ProbeResult } from "@/lib/httpProbe.functions";

const MAX_BODY = 512 * 1024;
const BLOCKED = new Set(["host", "content-length", "connection", "transfer-encoding", "upgrade", "keep-alive", "proxy-authorization", "te", "trailer"]);

export async function runProbe(data: ProbeInput): Promise<ProbeResult> {
    const started = Date.now();
        const headers = new Headers();
    for (const [k, v] of data.headers) {
      const name = k.trim();
      if (!name || BLOCKED.has(name.toLowerCase())) continue;
      try { headers.append(name, v); } catch { return { ok: false, error: `Encabezado no válido: ${name}`, ms: 0 }; }
    }
    if (!headers.has("user-agent")) headers.set("user-agent", "Depof-API-Tester/1.0");
    const hasBody = data.body !== undefined && data.body !== "" && !["GET", "HEAD"].includes(data.method);
    let method = data.method;
    let body = hasBody ? data.body : undefined;
    const redirects: string[] = [];
    try {
      let url = await assertPublicUrl(data.url);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20_000);
      try {
        for (let hop = 0; ; hop++) {
          const res = await fetch(url, { method, headers, redirect: "manual", signal: ctrl.signal, ...(body !== undefined ? { body } : {}) });
          const loc = res.headers.get("location");
          if (res.status >= 300 && res.status < 400 && loc && hop < 5) {
            redirects.push(`${res.status} → ${loc}`);
            url = await assertPublicUrl(new URL(loc, url).toString());
            if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) { method = "GET"; body = undefined; headers.delete("content-type"); }
            continue;
          }
          let text = "", size = 0, truncated = false;
          if (method !== "HEAD" && res.body) {
            const reader = res.body.getReader(); const chunks: Uint8Array[] = [];
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              size += value.byteLength;
              if (size > MAX_BODY) { truncated = true; chunks.push(value.slice(0, value.byteLength - (size - MAX_BODY))); await reader.cancel(); break; }
              chunks.push(value);
            }
            const all = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.byteLength; }
            text = new TextDecoder().decode(all);
          }
          return { ok: true, status: res.status, statusText: res.statusText, ms: Date.now() - started, headers: [...res.headers.entries()], body: text, size, truncated, finalUrl: url.toString(), redirects };
        }
      } finally { clearTimeout(timer); }
    } catch (e) {
      const msg = e instanceof Error ? (e.name === "AbortError" ? "Tardó más de 20 segundos y se canceló." : e.message) : String(e);
      return { ok: false, error: msg, ms: Date.now() - started, redirects };
    }
}
