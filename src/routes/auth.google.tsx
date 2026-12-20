// Inicio de sesión con Google para webs de depof publicadas con servidor (Vercel u otro dominio).
// La web manda aquí al visitante; al terminar, vuelve a esa web con su sesión de depof.auth.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { createLovableAuth } from "@lovable.dev/cloud-auth-js";
import { supabase } from "@/integrations/supabase/client";
import { dropCloudSession, exchangeGoogleSession } from "@/lib/depofAuth";

export const Route = createFileRoute("/auth/google")({
  head: () => ({ meta: [{ title: "Continuar con Google — depof" }, { name: "robots", content: "noindex" }] }),
  component: GoogleBridge,
});

const pendingKey = "depof-auth-google-bridge";

function readParams() {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const space = q.get("space") ?? "";
  const back = q.get("return") ?? "";
  try {
    const url = new URL(back);
    const okProtocol = url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
    if (!okProtocol || !/^[0-9a-f-]{36}$/i.test(space)) return null;
    return { space, back: url.origin + url.pathname, host: url.host };
  } catch { return null; }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function GoogleBridge() {
  const params = useMemo(readParams, []);
  const [state, setState] = useState<"confirm" | "working" | "error">("confirm");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!params) return;
    let pending: string | null = null;
    try { pending = sessionStorage.getItem(pendingKey); } catch { /* */ }
    if (pending !== params.space + "|" + params.back) return;
    try { sessionStorage.removeItem(pendingKey); } catch { /* */ }
    setState("working");
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("No se completó el inicio de sesión con Google. Inténtalo de nuevo.");
        const session = await exchangeGoogleSession(params.space, token);
        await dropCloudSession();
        window.location.replace(params.back + "#depof_auth_token=" + encodeURIComponent(session.token));
      } catch (err) {
        await dropCloudSession();
        setError((err as Error).message);
        setState("error");
      }
    })();
  }, [params]);

  const start = async () => {
    if (!params) return;
    setState("working"); setError("");
    try { sessionStorage.setItem(pendingKey, params.space + "|" + params.back); } catch { /* */ }
    try {
      const result = await createLovableAuth().signInWithOAuth("google", {
        redirect_uri: window.location.origin + window.location.pathname + window.location.search,
      });
      if (result.redirected) return;
      try { sessionStorage.removeItem(pendingKey); } catch { /* */ }
      if (result.error) throw result.error;
      const session = await exchangeGoogleSession(params.space, result.tokens.access_token);
      await dropCloudSession();
      window.location.replace(params.back + "#depof_auth_token=" + encodeURIComponent(session.token));
    } catch (err) {
      setError((err as Error).message);
      setState("error");
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background p-4">
      <div className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 text-center">
        {!params ? (
          <p className="text-sm text-destructive">Este enlace de inicio de sesión no es válido.</p>
        ) : state === "working" ? (
          <p className="text-sm text-muted-foreground">Conectando con Google…</p>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Continuar con Google</h1>
            <p className="text-sm text-muted-foreground">Vas a entrar en <span className="font-medium text-foreground">{params.host}</span> con tu cuenta de Google.</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button type="button" onClick={() => void start()} className="flex w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 py-2 text-sm font-medium text-[#3c4043] shadow-sm hover:bg-[#f8f9fa]">
              <GoogleIcon /> Continuar con Google
            </button>
            <a href={params.back} className="block text-sm text-muted-foreground underline">Volver</a>
          </>
        )}
      </div>
    </main>
  );
}
