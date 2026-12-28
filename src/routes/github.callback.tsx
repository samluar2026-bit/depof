// Vuelta de GitHub tras autorizar la app Depof: entrega el código a la ventana de Depof y se cierra.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/github/callback")({
  head: () => ({ meta: [{ title: "GitHub — depof" }, { name: "robots", content: "noindex" }] }),
  component: GithubCallback,
});

function GithubCallback() {
  const [msg, setMsg] = useState("Conectando con Depof…");
  const [manual, setManual] = useState<{ code: string; state: string } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const payload = { type: "depof-github-code", code: q.get("code") ?? "", state: q.get("state") ?? "", error: q.get("error") ?? "" };
    // GitHub envía Cross-Origin-Opener-Policy, que corta window.opener (sobre todo en celulares, donde la
    // ventana es una pestaña nueva). Por eso entregamos el código por tres vías del mismo origen.
    let sent = false;
    try { if (window.opener && !window.opener.closed) { window.opener.postMessage(payload, window.location.origin); sent = true; } } catch { /* opener cortado por COOP */ }
    try { const bc = new BroadcastChannel("depof-github"); bc.postMessage(payload); bc.close(); sent = true; } catch { /* navegador sin BroadcastChannel */ }
    try { localStorage.setItem("depof-github-code", JSON.stringify({ ...payload, at: Date.now() })); sent = true; } catch { /* almacenamiento bloqueado */ }
    if (!payload.state) { setMsg("Abre la exportación desde tu espacio de Depof y vuelve a intentarlo."); return; }
    if (!sent) { setMsg("No se pudo avisar a Depof. Vuelve a tu espacio e inténtalo otra vez."); return; }
    if (!window.opener && payload.code && payload.state) setManual({ code: payload.code, state: payload.state });
    setMsg(payload.error ? "Autorización cancelada. Vuelve a la pestaña de Depof." : "✅ Listo, vuelve a la pestaña de Depof: ya puedes seguir con GitHub.");
    setTimeout(() => { try { window.close(); } catch { /* algunos navegadores no dejan cerrarla */ } }, 1200);
  }, []);
  return <main className="grid min-h-dvh place-items-center p-6 text-center"><div className="space-y-3"><img src="/pwa-icon-192.png" alt="Depof" className="mx-auto size-16 rounded-2xl" /><p className="text-sm">{msg}</p>{manual && <section className="w-full max-w-xl space-y-3 rounded-lg border p-4 text-left"><p className="text-sm font-semibold">Código para Exportar a GitHub (MCP)</p><label className="block text-xs">Código OAuth<textarea readOnly value={manual.code} className="mt-1 w-full rounded border bg-background p-2 font-mono text-xs" rows={2} /></label><label className="block text-xs">State<textarea readOnly value={manual.state} className="mt-1 w-full rounded border bg-background p-2 font-mono text-xs" rows={2} /></label><p className="text-xs text-muted-foreground">Copia estos dos valores en la herramienta exportar_github. No compartas el código con otras personas.</p></section>}</div></main>;
}
