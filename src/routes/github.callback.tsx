// Vuelta de GitHub tras autorizar la app Depof: entrega el código a la ventana de Depof y se cierra.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/github/callback")({
  head: () => ({ meta: [{ title: "GitHub — depof" }, { name: "robots", content: "noindex" }] }),
  component: GithubCallback,
});

function GithubCallback() {
  const [msg, setMsg] = useState("Conectando con Depof…");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const payload = { type: "depof-github-code", code: q.get("code") ?? "", state: q.get("state") ?? "", error: q.get("error") ?? "" };
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, window.location.origin);
      setMsg(payload.error ? "Autorización cancelada. Puedes cerrar esta ventana." : "✅ Listo, vuelve a Depof. Esta ventana se cierra sola.");
      setTimeout(() => window.close(), 900);
    } else setMsg("Abre la exportación desde tu espacio de Depof y vuelve a intentarlo.");
  }, []);
  return <main className="grid min-h-dvh place-items-center p-6 text-center"><div className="space-y-3"><img src="/pwa-icon-192.png" alt="Depof" className="mx-auto size-16 rounded-2xl" /><p className="text-sm">{msg}</p></div></main>;
}
