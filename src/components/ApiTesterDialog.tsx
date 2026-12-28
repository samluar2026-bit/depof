import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Clock, Loader2, Plus, Send, Trash2, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { httpProbe, type ProbeResult } from "@/lib/httpProbe.functions";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
type Method = (typeof METHODS)[number];
type Hist = { method: Method; url: string; status?: number | undefined; ok: boolean; at: number };
const HKEY = "depof-api-tester-historial";
const BODY_TYPES = [
  { id: "json", label: "JSON", type: "application/json" },
  { id: "text", label: "Texto", type: "text/plain; charset=utf-8" },
  { id: "form", label: "Formulario", type: "application/x-www-form-urlencoded" },
] as const;

function pretty(body: string, headers: [string, string][]) {
  const ct = headers.find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
  if (/json/i.test(ct) || /^\s*[[{]/.test(body)) { try { return JSON.stringify(JSON.parse(body), null, 2); } catch { /* no es JSON */ } }
  return body;
}
const fmtSize = (n = 0) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/** Probador de API: envía HTTP y muestra si funciona y qué responde. */
export function ApiTesterDialog({ domain, onClose }: { domain?: string | null; onClose: () => void }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const [method, setMethod] = useState<Method>("GET");
  const [url, setUrl] = useState(domain ? `${origin}/p/${domain}` : "https://");
  const [headers, setHeaders] = useState<[string, string][]>([["", ""]]);
  const [body, setBody] = useState("");
  const [bodyType, setBodyType] = useState<(typeof BODY_TYPES)[number]["id"]>("json");
  const [tab, setTab] = useState<"headers" | "body">("headers");
  const [via, setVia] = useState<"server" | "browser">("server");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ProbeResult | null>(null);
  const [resTab, setResTab] = useState<"body" | "headers">("body");
  const [hist, setHist] = useState<Hist[]>([]);
  useEffect(() => { try { setHist(JSON.parse(localStorage.getItem(HKEY) || "[]")); } catch { /* nada */ } }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const canBody = !["GET", "HEAD"].includes(method);

  const send = async () => {
    setBusy(true); setRes(null);
    const hs = headers.filter(([k]) => k.trim());
    if (canBody && body && !hs.some(([k]) => k.toLowerCase() === "content-type")) hs.push(["Content-Type", BODY_TYPES.find((b) => b.id === bodyType)!.type]);
    let r: ProbeResult;
    if (bodyType === "json" && canBody && body.trim()) { try { JSON.parse(body); } catch (e) { setRes({ ok: false, error: `El cuerpo no es JSON válido: ${e instanceof Error ? e.message : e}`, ms: 0 }); setBusy(false); return; } }
    if (via === "server") {
      try { r = await httpProbe({ data: { url: url.trim(), method, headers: hs, body: canBody ? body : undefined } }); }
      catch (e) { r = { ok: false, error: e instanceof Error ? e.message : String(e), ms: 0 }; }
    } else {
      const t = Date.now();
      try {
        const out = await fetch(url.trim(), { method, headers: hs, ...(canBody && body ? { body } : {}) });
        const text = method === "HEAD" ? "" : await out.text();
        r = { ok: true, status: out.status, statusText: out.statusText, ms: Date.now() - t, headers: [...out.headers.entries()], body: text.slice(0, 512 * 1024), size: new Blob([text]).size, truncated: text.length > 512 * 1024, finalUrl: out.url };
      } catch (e) { r = { ok: false, error: `${e instanceof Error ? e.message : e}. Desde el navegador muchas APIs bloquean la petición por CORS: prueba con «Servidor de Depof».`, ms: Date.now() - t }; }
    }
    setRes(r); setResTab("body"); setBusy(false);
    const next = [{ method, url: url.trim(), status: r.status, ok: r.ok && (r.status ?? 0) < 400, at: Date.now() }, ...hist.filter((h) => !(h.url === url.trim() && h.method === method))].slice(0, 10);
    setHist(next); try { localStorage.setItem(HKEY, JSON.stringify(next)); } catch { /* nada */ }
  };

  const verdict = !res ? null : !res.ok
    ? { icon: XCircle, cls: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400", text: "No funciona: no hubo respuesta", detail: res.error }
    : (res.status ?? 0) < 300 ? { icon: CheckCircle2, cls: "border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400", text: "Funciona y responde", detail: "" }
    : (res.status ?? 0) < 400 ? { icon: CircleAlert, cls: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400", text: "Responde con una redirección", detail: "" }
    : { icon: CircleAlert, cls: "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-400", text: (res.status ?? 0) < 500 ? "Responde, pero con un error de la petición" : "Responde, pero el servidor falló", detail: "" };
  const statusCls = (s?: number) => !s ? "bg-muted" : s < 300 ? "bg-green-600 text-white" : s < 400 ? "bg-blue-600 text-white" : s < 500 ? "bg-orange-500 text-white" : "bg-red-600 text-white";
  const tabCls = (on: boolean) => `rounded-md px-3 py-1 text-sm ${on ? "bg-background font-medium shadow-sm" : "text-muted-foreground"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4 animate-in fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Probador de API" className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border bg-background shadow-2xl sm:max-h-[92vh] sm:rounded-2xl animate-in zoom-in-95">
        <header className="flex items-center gap-3 border-b px-4 py-3">
          <Send className="size-5 text-primary" />
          <div className="min-w-0 flex-1"><h2 className="font-semibold leading-tight">Probador de API</h2><p className="truncate text-xs text-muted-foreground">Envía una petición HTTP y mira si funciona y qué responde</p></div>
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Cerrar"><X className="size-5" /></button>
        </header>
        <div className="space-y-4 overflow-y-auto p-4">
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <select value={method} onChange={(e) => setMethod(e.target.value as Method)} aria-label="Método" className="h-10 rounded-md border bg-background px-2 font-mono text-sm font-semibold">
              {METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.ejemplo.com/datos" aria-label="URL" className="h-10 flex-1 font-mono text-sm" />
            <Button type="submit" className="h-10" disabled={busy || !/^https?:\/\/.+/.test(url.trim())}>{busy ? <Loader2 className="animate-spin" /> : <Send />}Enviar</Button>
          </form>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Enviar desde:</span>
            <div className="inline-flex rounded-lg bg-muted p-0.5">
              <button type="button" className={tabCls(via === "server")} onClick={() => setVia("server")}>Servidor de Depof</button>
              <button type="button" className={tabCls(via === "browser")} onClick={() => setVia("browser")}>Mi navegador</button>
            </div>
            {domain && <button type="button" className="ml-auto text-primary underline-offset-2 hover:underline" onClick={() => { setMethod("GET"); setUrl(`${origin}/p/${domain}`); }}>Usar mi web publicada</button>}
          </div>

          <div>
            <div className="mb-2 inline-flex rounded-lg bg-muted p-0.5">
              <button type="button" className={tabCls(tab === "headers")} onClick={() => setTab("headers")}>Encabezados ({headers.filter(([k]) => k.trim()).length})</button>
              <button type="button" className={tabCls(tab === "body")} onClick={() => setTab("body")}>Cuerpo</button>
            </div>
            {tab === "headers" ? (
              <div className="space-y-2">
                {headers.map(([k, v], i) => (
                  <div key={i} className="flex gap-2">
                    <Input value={k} placeholder="Nombre (ej.: Authorization)" aria-label={`Encabezado ${i + 1}`} className="font-mono text-xs" onChange={(e) => setHeaders((h) => h.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                    <Input value={v} placeholder="Valor" aria-label={`Valor ${i + 1}`} className="font-mono text-xs" onChange={(e) => setHeaders((h) => h.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Quitar encabezado ${i + 1}`} onClick={() => setHeaders((h) => (h.length > 1 ? h.filter((_, j) => j !== i) : [["", ""]]))}><Trash2 className="size-4" /></Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => setHeaders((h) => [...h, ["", ""]])}><Plus />Añadir encabezado</Button>
              </div>
            ) : !canBody ? <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{method} no lleva cuerpo. Cambia a POST, PUT, PATCH o DELETE.</p> : (
              <div className="space-y-2">
                <div className="flex gap-1">{BODY_TYPES.map((b) => <button key={b.id} type="button" onClick={() => setBodyType(b.id)} className={`rounded-md border px-2 py-1 text-xs ${bodyType === b.id ? "border-primary bg-primary/10" : ""}`}>{b.label}</button>)}</div>
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} className="font-mono text-xs" placeholder={bodyType === "json" ? '{\n  "nombre": "Depof"\n}' : bodyType === "form" ? "nombre=Depof&tipo=web" : "Texto…"} aria-label="Cuerpo" />
              </div>
            )}
          </div>

          {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Enviando…</p>}
          {res && verdict && (
            <section className="space-y-3">
              <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${verdict.cls}`}>
                <verdict.icon className="mt-0.5 size-5 shrink-0" />
                <div className="min-w-0"><b>{verdict.text}</b>{verdict.detail && <p className="mt-0.5 break-words">{verdict.detail}</p>}</div>
              </div>
              {res.ok && (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 font-mono font-semibold ${statusCls(res.status)}`}>{res.status} {res.statusText}</span>
                    <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock className="size-3.5" />{res.ms} ms</span>
                    <span className="text-muted-foreground">{fmtSize(res.size)}{res.truncated ? " (recortado a 512 KB)" : ""}</span>
                    {!!res.redirects?.length && <span className="text-muted-foreground">Redirecciones: {res.redirects.join(" · ")}</span>}
                  </div>
                  <div className="inline-flex rounded-lg bg-muted p-0.5">
                    <button type="button" className={tabCls(resTab === "body")} onClick={() => setResTab("body")}>Respuesta</button>
                    <button type="button" className={tabCls(resTab === "headers")} onClick={() => setResTab("headers")}>Encabezados ({res.headers?.length ?? 0})</button>
                  </div>
                  {resTab === "body"
                    ? <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-3 font-mono text-xs">{res.body ? pretty(res.body, res.headers ?? []) : <span className="text-muted-foreground">(sin cuerpo)</span>}</pre>
                    : <div className="max-h-80 overflow-auto rounded-md border font-mono text-xs">{(res.headers ?? []).map(([k, v]) => <div key={k + v} className="flex gap-2 border-b px-3 py-1.5 last:border-0"><b className="shrink-0">{k}:</b><span className="break-all">{v}</span></div>)}</div>}
                </>
              )}
            </section>
          )}

          {hist.length > 0 && (
            <details className="rounded-lg border p-2 text-sm">
              <summary className="cursor-pointer select-none">Historial ({hist.length})</summary>
              <div className="mt-2 space-y-1">
                {hist.map((h) => (
                  <button key={h.at} type="button" onClick={() => { setMethod(h.method); setUrl(h.url); }} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-muted">
                    <span className="w-14 shrink-0 font-mono text-xs font-semibold">{h.method}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{h.url}</span>
                    <span className={`rounded px-1.5 text-xs ${statusCls(h.status)}`}>{h.status ?? "✕"}</span>
                  </button>
                ))}
              </div>
            </details>
          )}
          <p className="text-xs text-muted-foreground">«Servidor de Depof» evita los bloqueos CORS y solo permite direcciones públicas (no localhost ni redes privadas). No guardes claves reales en el historial: solo se guardan método y URL.</p>
        </div>
      </div>
    </div>
  );
}
