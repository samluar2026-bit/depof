// depof.auth para proyectos propios (TanStack Start/Router, Next.js, Vite, Express…) en
// «Publicar con servidor», tanto en Node.js (WebContainer) como en GitHub + Vercel.
// En vez de rechazar el proyecto, Depof añade un pequeño script que pide iniciar sesión
// (correo y contraseña o Google) antes de mostrar la web y deja window.depof.auth.user listo.
// No cambia el diseño ni la lógica del proyecto: solo añade archivos y una línea de importación.
import { DEPOF_DB_KEY } from "@/lib/depofDb";

const DEPOF_PUBLIC_URL = "https://depof.lovable.app";
const DEPOF_AUTH_DB = "https://gcvxwimitqytrracyjlt.supabase.co";

export const AUTH_GATE_PUBLIC_PATH = "depof-auth.js";
const MODULE_NAME = "depof-auth-gate";

type GateFile = { path: string; content: string };

const GATE_BODY = String.raw`
  if (window.__depofAuthGate) return;
  window.__depofAuthGate = true;
  var SPACE = __SPACE_ID__, DB = __DB__, KEY = __DB_KEY__, DEPOF = __DEPOF_URL__, PROVIDER = "depof";
  var TOKEN_KEY = "depof-auth:" + SPACE;
  var root = document.documentElement;
  var locked = true, gate = null, user = null, resolveReady;
  var ready = new Promise(function (r) { resolveReady = r; });
  var d = window.depof = window.depof || {};
  d.auth = {
    enabled: true, user: null, ready: ready,
    getUser: function () { return ready; },
    signOut: function () {
      var t = readToken(); dropToken();
      try { if (window.parent !== window) window.parent.postMessage({ depofAuth: "signout" }, "*"); } catch (e) {}
      return (t ? (PROVIDER === "supabase" ? supaRequest("logout", null, t).catch(function () {}) : rpc("depof_auth_sign_out", { p_token: t }).catch(function () {})) : Promise.resolve()).then(function () { location.reload(); });
    }
  };
  function readToken() { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
  function saveToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) {} }
  function dropToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} }
  function rpc(fn, args) {
    return fetch(DB + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify(args) })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) throw new Error((data && data.message) || "No se pudo conectar con depof.auth");
        return data;
      }); });
  }
  function supaRequest(path, body, token) {
    var headers = { apikey: KEY, "content-type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    return fetch(DB + "/auth/v1/" + path, { method: body === null && path === "user" ? "GET" : "POST", headers: headers, ...(body === null || body === undefined ? {} : { body: JSON.stringify(body) }) })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) throw new Error((data && (data.msg || data.message || data.error_description || data.error)) || "Error de Supabase Auth");
        return data;
      }); });
  }
  function toUser(u) { return { id: u.id, email: u.email || "", name: (u.user_metadata && (u.user_metadata.name || u.user_metadata.full_name)) || null, created_at: u.created_at || new Date().toISOString() }; }
  function loadProvider() {
    return fetch(DB + "/rest/v1/depof_auth_settings?select=auth_provider&space_id=eq." + encodeURIComponent(SPACE), { headers: { apikey: KEY } })
      .then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) { PROVIDER = rows && rows[0] && rows[0].auth_provider === "supabase" ? "supabase" : "depof"; });
  }
  // Oculta la web hasta comprobar la sesión (sin tocar el código del proyecto).
  var style = document.createElement("style");
  style.id = "depof-auth-hide";
  style.textContent = "html[data-depof-auth=locked] body>*:not(#depof-auth-gate){visibility:hidden!important}html[data-depof-auth=locked],html[data-depof-auth=locked] body{overflow:hidden!important}";
  (document.head || root).appendChild(style);
  root.setAttribute("data-depof-auth", "locked");
  new MutationObserver(function () {
    if (locked && root.getAttribute("data-depof-auth") !== "locked") root.setAttribute("data-depof-auth", "locked");
    if (locked && gate && document.body && !document.body.contains(gate)) document.body.appendChild(gate);
    if (locked && !document.getElementById("depof-auth-hide")) (document.head || root).appendChild(style);
  }).observe(root, { attributes: true, childList: true, subtree: true });

  function unlock(u) {
    user = u; locked = false; d.auth.user = u;
    root.removeAttribute("data-depof-auth");
    if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
    if (style.parentNode) style.parentNode.removeChild(style);
    resolveReady(u);
    try { window.dispatchEvent(new CustomEvent("depof-auth", { detail: u })); } catch (e) {}
  }

  var hash = location.hash || "";
  var tokenMatch = hash.match(/depof_auth_token=([^&]+)/);
  var errorMatch = hash.match(/depof_auth_error=([^&]+)/);
  if (tokenMatch || errorMatch) { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {} }
  if (tokenMatch) saveToken(decodeURIComponent(tokenMatch[1]));
  var firstError = errorMatch ? decodeURIComponent(errorMatch[1]) : "";

  function whenBody(fn) { if (document.body) fn(); else document.addEventListener("DOMContentLoaded", fn); }

  function showGate() {
    whenBody(function () {
      if (!locked) return;
      gate = document.createElement("div");
      gate.id = "depof-auth-gate";
      gate.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;visibility:visible");
      var shadow = gate.attachShadow ? gate.attachShadow({ mode: "open" }) : gate;
      var mode = "in";
      shadow.innerHTML = '<style>*{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}.w{position:fixed;inset:0;display:grid;place-items:center;padding:16px;background:#fafafa;overflow:auto}form{width:100%;max-width:360px;display:grid;gap:12px;background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:24px;box-shadow:0 10px 30px rgba(0,0,0,.08)}h1{margin:0;font-size:20px;color:#18181b}p{margin:0;font-size:13px;color:#71717a}input{width:100%;padding:10px 12px;border:1px solid #d4d4d8;border-radius:8px;font-size:14px}button{padding:10px 16px;border-radius:8px;font-size:14px;cursor:pointer}.g{display:flex;align-items:center;justify-content:center;gap:12px;border:1px solid #dadce0;background:#fff;color:#3c4043;font-weight:500}.s{border:0;background:#2563eb;color:#fff;font-weight:600}.l{border:0;background:none;color:#2563eb;font-size:13px}.e{color:#dc2626}.o{display:flex;align-items:center;gap:12px;font-size:12px;color:#71717a}.o span{height:1px;flex:1;background:#e4e4e7}.f{text-align:center;font-size:11px}</style>' +
        '<div class="w"><form><h1></h1><p>Esta web pide una cuenta para entrar.</p>' +
        '<button type="button" class="g"><svg viewBox="0 0 48 48" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Continuar con Google</button>' +
        '<div class="o"><span></span>o con tu correo<span></span></div>' +
        '<input name="name" placeholder="Nombre" maxlength="60" autocomplete="name">' +
        '<input name="email" type="email" required placeholder="Correo" autocomplete="email">' +
        '<input name="password" type="password" required minlength="6" maxlength="72" placeholder="Contraseña (mínimo 6)">' +
        '<p class="e" role="alert"></p><button type="submit" class="s"></button><button type="button" class="l"></button>' +
        '<p class="f">Protegido con depof.auth</p></form></div>';
      var form = shadow.querySelector("form"), title = shadow.querySelector("h1"), err = shadow.querySelector(".e");
      var nameInput = shadow.querySelector("input[name=name]"), submit = shadow.querySelector(".s"), toggle = shadow.querySelector(".l");
      function paint() {
        title.textContent = mode === "in" ? "Iniciar sesión" : "Crear cuenta";
        submit.textContent = mode === "in" ? "Entrar" : "Crear cuenta";
        toggle.textContent = mode === "in" ? "¿No tienes cuenta? Crear una" : "¿Ya tienes cuenta? Iniciar sesión";
        nameInput.style.display = mode === "up" ? "" : "none";
      }
      function setError(text) { err.textContent = text || ""; err.style.display = text ? "" : "none"; }
      paint(); setError(firstError);
      toggle.addEventListener("click", function () { mode = mode === "in" ? "up" : "in"; setError(""); paint(); });
      shadow.querySelector(".g").addEventListener("click", function () {
        // Dentro de «Publicar con servidor → Node.js» la página de Depof ya pidió la sesión.
        if (PROVIDER === "supabase") { location.href = DB + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.href.split("#")[0]); return; }
        if (window.parent !== window) { try { window.parent.postMessage({ depofAuth: "google" }, "*"); } catch (e) {} return; }
        location.href = DEPOF + "/auth/google?space=" + encodeURIComponent(SPACE) + "&return=" + encodeURIComponent(location.origin + location.pathname);
      });
      form.addEventListener("submit", function (ev) {
        ev.preventDefault(); setError(""); submit.disabled = true; submit.textContent = "Un momento…";
        var email = shadow.querySelector("input[name=email]").value, password = shadow.querySelector("input[name=password]").value;
        var call = PROVIDER === "supabase"
          ? (mode === "in" ? supaRequest("token?grant_type=password", { email: email, password: password }) : supaRequest("signup?redirect_to=" + encodeURIComponent(location.href.split("#")[0]), { email: email, password: password, data: { name: nameInput.value } }))
          : (mode === "in" ? rpc("depof_auth_sign_in", { p_space_id: SPACE, p_email: email, p_password: password }) : rpc("depof_auth_sign_up", { p_space_id: SPACE, p_email: email, p_password: password, p_name: nameInput.value }));
        call.then(function (session) {
          if (PROVIDER === "supabase") {
            if (!session.access_token) throw new Error("Te enviamos un correo de confirmación de Supabase. Confirma tu email y después inicia sesión.");
            saveToken(session.access_token); unlock(toUser(session.user));
          } else { saveToken(session.token); unlock(session.user); }
        })
          .catch(function (e) { setError(e.message); submit.disabled = false; paint(); });
      });
      document.body.appendChild(gate);
    });
  }

  function checkSession() {
    var hash = new URLSearchParams((location.hash || "").replace(/^#/, ""));
    var oauthToken = hash.get("access_token");
    if (oauthToken) { saveToken(oauthToken); try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {} }
    var token = readToken();
    if (!token) { showGate(); return; }
    var check = PROVIDER === "supabase"
      ? supaRequest("user", null, token).then(toUser)
      : rpc("depof_auth_get_user", { p_space_id: SPACE, p_token: token });
    check.then(function (found) { if (found) unlock(found); else { dropToken(); showGate(); } })
      .catch(function () { dropToken(); showGate(); });
  }
  loadProvider().then(checkSession).catch(function () { showGate(); });
`;

function fill(spaceId: string) {
  return GATE_BODY
    .replace("__SPACE_ID__", JSON.stringify(spaceId))
    .replace("__DB__", JSON.stringify(DEPOF_AUTH_DB))
    .replace("__DB_KEY__", JSON.stringify(DEPOF_DB_KEY))
    .replace("__DEPOF_URL__", JSON.stringify(DEPOF_PUBLIC_URL));
}

/** Script clásico para <script src="/depof-auth.js"> (se ejecuta antes que la app). */
export function authGateScript(spaceId: string) {
  return "/* Generado por depof: depof.auth */\n(function () {\n" + fill(spaceId) + "\n})();\n";
}

/** Módulo para importar desde el código (TanStack Start, Next.js). En el servidor no hace nada. */
export function authGateModule(spaceId: string) {
  return "// @ts-nocheck\n/* eslint-disable */\n// Generado por depof: depof.auth (pide iniciar sesión antes de mostrar la web).\nexport {};\nif (typeof window !== \"undefined\") (function () {\n" + fill(spaceId) + "\n})();\n";
}

const TAG = '<script src="/depof-auth.js"></script>';

function injectHtmlTag(html: string) {
  if (html.includes("/depof-auth.js")) return html;
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (m) => m + TAG);
  if (/<html\b[^>]*>/i.test(html)) return html.replace(/<html\b[^>]*>/i, (m) => m + TAG);
  return TAG + html;
}

function prependImport(source: string, spec: string) {
  const line = `import "${spec}";`;
  if (source.includes(spec)) return source;
  // Respeta las directivas "use client" / "use server" del principio del archivo.
  const directive = source.match(/^(\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*["']use (?:client|server)["'];?\s*\n)/);
  if (directive?.[1]) return directive[1] + line + "\n" + source.slice(directive[1].length);
  return line + "\n" + source;
}

const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");

/**
 * Activa depof.auth en un proyecto propio sin rechazarlo:
 * - Añade public/depof-auth.js y lo carga desde cada index.html (Vite, TanStack Router, webs estáticas).
 * - TanStack Start: <script src="/depof-auth.js" /> en el <head> de __root y un import en router.tsx.
 * - Next.js: instrumentation-client.ts (se ejecuta antes de la app) y un import en pages/_app.
 */
export function withAuthGate<T extends GateFile>(files: T[], spaceId: string): GateFile[] {
  const out: GateFile[] = files.map((file) => ({ ...file }));
  const paths = new Set(out.map((file) => file.path));
  const add = (path: string, content: string) => {
    const existing = out.find((file) => file.path === path);
    if (existing) existing.content = content; else { out.push({ path, content }); paths.add(path); }
  };
  add(`public/${AUTH_GATE_PUBLIC_PATH}`, authGateScript(spaceId));

  for (const file of out) {
    if (/(^|\/)index\.html$/i.test(file.path) && !/(^|\/)(node_modules|dist|build|\.next|\.output)\//.test(file.path)) {
      file.content = injectHtmlTag(file.content);
    }
  }

  let manifest: Record<string, any> = {};
  try { manifest = JSON.parse(out.find((file) => file.path === "package.json")?.content || "{}"); } catch { /* sin package.json */ }
  const deps = { ...(manifest["dependencies"] ?? {}), ...(manifest["devDependencies"] ?? {}) };

  // TanStack Start / Router
  if (deps["@tanstack/react-start"] || deps["@tanstack/start"] || deps["@tanstack/react-router"]) {
    const rootFile = out.find((file) => /^(src\/)?(app\/)?routes\/__root\.(tsx|jsx)$/.test(file.path));
    if (rootFile && /<head\b[^>]*>/.test(rootFile.content) && !rootFile.content.includes("/depof-auth.js")) {
      rootFile.content = rootFile.content.replace(/<head\b([^>]*)>/, (m) => m + '<script src="/depof-auth.js" />');
    }
    const entry = out.find((file) => /^(src\/)?(app\/)?(router|client|main)\.(tsx|ts|jsx|js)$/.test(file.path))
      ?? rootFile;
    if (entry) {
      const dir = dirOf(entry.path);
      add(`${dir}${MODULE_NAME}.ts`, authGateModule(spaceId));
      const target = out.find((file) => file.path === entry.path)!;
      target.content = prependImport(target.content, `./${MODULE_NAME}`);
    }
  }

  // Next.js (app y pages router)
  if (deps.next) {
    const usesSrc = [...paths].some((p) => /^src\/(app|pages)\//.test(p));
    const base = usesSrc ? "src/" : "";
    add(`${base}${MODULE_NAME}.ts`, authGateModule(spaceId));
    const instrumentation = out.find((file) => /^(src\/)?instrumentation-client\.(ts|js)$/.test(file.path));
    if (instrumentation) instrumentation.content = prependImport(instrumentation.content, `./${MODULE_NAME}`);
    else add(`${base}instrumentation-client.ts`, `import "./${MODULE_NAME}";\n`);
    const app = out.find((file) => /^(src\/)?pages\/_app\.(tsx|jsx|ts|js)$/.test(file.path));
    if (app) app.content = prependImport(app.content, `../${MODULE_NAME}`);
  }
  return out;
}
