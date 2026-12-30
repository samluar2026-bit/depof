// depof.auth para "Publicar con servidor": la web va dentro de una página Next.js que pide
// iniciar sesión (correo y contraseña o Google) antes de mostrarla, igual que /p/<dominio>.
import { DEPOF_DB_KEY } from "@/lib/depofDb";

export const DEPOF_PUBLIC_URL = "https://depof.lovable.app";

const GATE_SOURCE = String.raw`"use client";
import { useEffect, useState, type FormEvent } from "react";
import { SITE_HTML } from "./site-html";

const SPACE_ID = __SPACE_ID__;
const DB = "https://gcvxwimitqytrracyjlt.supabase.co";
const KEY = __DB_KEY__;
const DEPOF = __DEPOF_URL__;
const TOKEN_KEY = "depof-auth:" + SPACE_ID;
const PROVIDER_URL = DB + "/rest/v1/depof_auth_settings?select=auth_provider&space_id=eq." + encodeURIComponent(SPACE_ID);

type User = { id: string; email: string; name: string | null; created_at: string };

async function rpc(fn: string, args: Record<string, unknown>) {
  const res = await fetch(DB + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: KEY, "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || "No se pudo conectar con depof.auth");
  return data;
}

async function supaAuth(path: string, body?: unknown, token?: string) {
  const res = await fetch(DB + "/auth/v1/" + path, { method: path === "user" ? "GET" : "POST", headers: { apikey: KEY, "content-type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.msg || data?.message || data?.error_description || data?.error || "Error de Supabase Auth");
  return data;
}
function asUser(u: any): User { return { id: u.id, email: u.email || "", name: u.user_metadata?.name || u.user_metadata?.full_name || null, created_at: u.created_at || new Date().toISOString() }; }
function readToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
function saveToken(t: string) { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* */ } }
function dropToken() { try { localStorage.removeItem(TOKEN_KEY); } catch { /* */ } }

function withAuth(html: string, user: User) {
  const json = JSON.stringify(user).replace(/</g, "\\u003c");
  const script = "<script>(function(){var d=window.depof=window.depof||{};d.auth={enabled:true,user:" + json + ",getUser:function(){return Promise.resolve(this.user)},signOut:function(){parent.postMessage({depofAuth:\"signout\"},\"*\")}};})();</script>";
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + script);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => m + script);
  return script + html;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

const field = { width: "100%", boxSizing: "border-box" as const, padding: "10px 12px", border: "1px solid #d4d4d8", borderRadius: 8, fontSize: 14 };

export default function DepofAuthGate() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState<"depof" | "supabase">("depof");

  useEffect(() => {
    void (async () => {
      try {
        const configRes = await fetch(PROVIDER_URL, { headers: { apikey: KEY } });
        const config = configRes.ok ? await configRes.json() : [];
        const activeProvider = config?.[0]?.auth_provider === "supabase" ? "supabase" : "depof";
        setProvider(activeProvider);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const oldToken = window.location.hash.match(/depof_auth_token=([^&]+)/);
        const oauthToken = hash.get("access_token");
        const errorMatch = window.location.hash.match(/depof_auth_error=([^&]+)/);
        if (oldToken || oauthToken || errorMatch) window.history.replaceState(null, "", window.location.pathname + window.location.search);
        if (oldToken) saveToken(decodeURIComponent(oldToken[1]));
        if (oauthToken) saveToken(oauthToken);
        if (errorMatch) setError(decodeURIComponent(errorMatch[1]));
        const token = readToken();
        if (token) {
          const supaUser = activeProvider === "supabase" ? await supaAuth("user", undefined, token).catch(() => null) : null;
          const found = activeProvider === "supabase" ? (supaUser ? asUser(supaUser) : null) : await rpc("depof_auth_get_user", { p_space_id: SPACE_ID, p_token: token }).catch(() => null);
          if (found) setUser(found as User); else dropToken();
        }
      } finally { setChecking(false); }
    })();
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.depofAuth === "signout") {
        const token = readToken();
        dropToken();
        setUser(null);
        if (token) void (provider === "supabase" ? supaAuth("logout", {}, token) : rpc("depof_auth_sign_out", { p_token: token })).catch(() => {});
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [provider]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      if (provider === "supabase") {
        const session = mode === "in"
          ? await supaAuth("token?grant_type=password", { email, password })
          : await supaAuth("signup?redirect_to=" + encodeURIComponent(window.location.origin + window.location.pathname), { email, password, data: { name } });
        if (!session.access_token) throw new Error("Te enviamos un correo de confirmación de Supabase. Confirma tu email y después inicia sesión.");
        saveToken(session.access_token);
        setUser(asUser(session.user));
      } else {
        const session = mode === "in"
          ? await rpc("depof_auth_sign_in", { p_space_id: SPACE_ID, p_email: email, p_password: password })
          : await rpc("depof_auth_sign_up", { p_space_id: SPACE_ID, p_email: email, p_password: password, p_name: name });
        saveToken(session.token);
        setUser(session.user);
      }
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  const google = () => {
    const back = window.location.origin + window.location.pathname;
    window.location.href = provider === "supabase"
      ? DB + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(back)
      : DEPOF + "/auth/google?space=" + encodeURIComponent(SPACE_ID) + "&return=" + encodeURIComponent(back);
  };

  if (checking) return <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", color: "#71717a" }}>Cargando…</main>;

  if (user) {
    return <iframe key={user.id} title="Web publicada" srcDoc={withAuth(SITE_HTML, user)} style={{ display: "block", width: "100%", height: "100dvh", border: 0 }} />;
  }

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16, background: "#fafafa", fontFamily: "system-ui, sans-serif" }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 360, display: "grid", gap: 12, background: "#fff", border: "1px solid #e4e4e7", borderRadius: 12, padding: 24 }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>{mode === "in" ? "Iniciar sesión" : "Crear cuenta"}</h1>
        <p style={{ margin: 0, fontSize: 13, color: "#71717a" }}>Esta web pide una cuenta para entrar.</p>
        <button type="button" onClick={google} disabled={busy} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: "10px 16px", border: "1px solid #dadce0", borderRadius: 8, background: "#fff", color: "#3c4043", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>
          <GoogleIcon /> Continuar con Google
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12, color: "#71717a" }}><span style={{ height: 1, flex: 1, background: "#e4e4e7" }} />o con tu correo<span style={{ height: 1, flex: 1, background: "#e4e4e7" }} /></div>
        {mode === "up" && <input style={field} placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} />}
        <input style={field} type="email" required placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input style={field} type="password" required minLength={6} placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p style={{ margin: 0, fontSize: 13, color: "#dc2626" }}>{error}</p>}
        <button type="submit" disabled={busy} style={{ padding: "10px 16px", border: 0, borderRadius: 8, background: "#2563eb", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
          {busy ? "Un momento…" : mode === "in" ? "Entrar" : "Crear cuenta"}
        </button>
        <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); }} style={{ border: 0, background: "none", color: "#2563eb", fontSize: 13, cursor: "pointer" }}>
          {mode === "in" ? "¿No tienes cuenta? Crear una" : "¿Ya tienes cuenta? Iniciar sesión"}
        </button>
      </form>
    </main>
  );
}
`;

export function authGatePage(spaceId: string) {
  return GATE_SOURCE
    .replace("__SPACE_ID__", JSON.stringify(spaceId))
    .replace("__DB_KEY__", JSON.stringify(DEPOF_DB_KEY))
    .replace("__DEPOF_URL__", JSON.stringify(DEPOF_PUBLIC_URL));
}

export function siteHtmlModule(html: string) {
  return "// Generado por depof: la web solo se muestra después de iniciar sesión.\nexport const SITE_HTML = " + JSON.stringify(html) + ";\n";
}

export async function serverAuthEnabled(spaceId: string) {
  const res = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/rest/v1/depof_auth_settings?select=enabled&space_id=eq." + encodeURIComponent(spaceId), {
    headers: { apikey: DEPOF_DB_KEY },
  });
  if (!res.ok) throw new Error("No se pudo comprobar si depof.auth está activado (HTTP " + res.status + ").");
  const rows = (await res.json()) as { enabled: boolean }[];
  return !!rows[0]?.enabled;
}
