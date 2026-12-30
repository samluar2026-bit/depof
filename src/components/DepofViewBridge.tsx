import { useEffect, useState } from "react";

// Puente de view_depof: deja que Depof AI (desde la vista en vivo del MCP) use esta web real de depof.
// Solo se activa si depof está embebido con ?depof_view=1 y el usuario lo permite una vez en esta vista.
// La IA no manda JavaScript: manda acciones (clic, escribir, tecla…) y recibe lo que pasó.
type Accion = { tipo: string; objetivo?: string; texto?: string; enter?: boolean; ms?: number; ruta?: string; direccion?: string };
type Paso = { n: number; accion: string; ok: boolean; detalle: string };

const ALLOW_KEY = "depof-view-permitido";
const MAX_TEXT = 6000;

const visible = (el: Element) => {
  const r = (el as HTMLElement).getBoundingClientRect?.();
  const st = window.getComputedStyle(el);
  return !!r && r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none";
};
const norm = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const labelOf = (el: Element) =>
  norm((el as HTMLElement).innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") || (el as HTMLInputElement).value || el.getAttribute("alt"));

function find(objetivo: string, kind: "click" | "campo"): HTMLElement | null {
  const goal = objetivo.trim();
  if (!goal) return null;
  try {
    if (/^[#.[]|^[a-z]+[#.[:]/i.test(goal)) {
      const bySel = document.querySelector(goal);
      if (bySel && visible(bySel)) return bySel as HTMLElement;
    }
  } catch { /* no era un selector */ }
  const want = norm(goal);
  const sel = kind === "campo"
    ? "input, textarea, select, [contenteditable=true]"
    : "button, a, [role=button], [role=tab], [role=menuitem], [role=option], [role=switch], [role=checkbox], label, summary, input[type=button], input[type=submit], [onclick], [tabindex]";
  const els = Array.from(document.querySelectorAll(sel)).filter(visible);
  if (kind === "campo") {
    for (const el of els) {
      const id = el.getAttribute("id");
      const lab = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
      const names = [el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.getAttribute("name"), lab?.textContent].map(norm);
      if (names.some((n) => n && (n === want || n.includes(want)))) return el as HTMLElement;
    }
    return null;
  }
  return (els.find((el) => labelOf(el) === want) ?? els.find((el) => labelOf(el).includes(want)) ??
    (Array.from(document.querySelectorAll("body *")).filter((el) => visible(el) && el.children.length === 0 && norm(el.textContent) === want)[0] as Element | undefined) ??
    null) as HTMLElement | null;
}

function setValue(el: HTMLElement, value: string) {
  if (el.isContentEditable) { el.focus(); el.textContent = value; el.dispatchEvent(new InputEvent("input", { bubbles: true })); return; }
  const input = el as HTMLInputElement;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  input.focus();
  setter ? setter.call(input, value) : (input.value = value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function key(el: Element, k: string) {
  const code = k === " " || /^space$/i.test(k) ? " " : k;
  for (const type of ["keydown", "keypress", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: code, bubbles: true, cancelable: true }));
  if (code === "Enter") (el as HTMLInputElement).form?.requestSubmit?.();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Espera hasta 4 s a que el elemento aparezca (animaciones, carga de datos).
async function findSoon(objetivo: string, kind: "click" | "campo") {
  for (let i = 0; i < 16; i++) {
    const el = find(objetivo, kind);
    if (el) return el;
    await sleep(250);
  }
  return null;
}

export function snapshot() {
  const botones = Array.from(document.querySelectorAll("button, a, [role=button]")).filter(visible).map(labelOf).filter(Boolean);
  const campos = Array.from(document.querySelectorAll("input, textarea, select")).filter(visible)
    .map((el) => norm(el.getAttribute("placeholder") || el.getAttribute("aria-label") || el.getAttribute("name"))).filter(Boolean);
  return {
    url: location.href,
    titulo: document.title,
    texto_visible: (document.body?.innerText ?? "").replace(/\n{3,}/g, "\n\n").slice(0, MAX_TEXT),
    botones: [...new Set(botones)].slice(0, 80),
    campos: [...new Set(campos)].slice(0, 40),
  };
}

async function run(a: Accion, n: number): Promise<Paso> {
  const accion = `${a.tipo}${a.objetivo ? ` «${a.objetivo}»` : ""}${a.ruta ? ` ${a.ruta}` : ""}`;
  const ok = (detalle: string): Paso => ({ n, accion, ok: true, detalle });
  const bad = (detalle: string): Paso => ({ n, accion, ok: false, detalle });
  const before = norm(document.body?.innerText).length;
  switch (a.tipo) {
    case "click": {
      const el = await findSoon(a.objetivo ?? "", "click");
      if (!el) return bad(`No encontré «${a.objetivo}» en la pantalla.`);
      el.scrollIntoView({ block: "center" });
      el.click();
      await sleep(600);
      return ok(`Toqué «${labelOf(el).slice(0, 80) || a.objetivo}». ${norm(document.body?.innerText).length !== before ? "La pantalla cambió." : "La pantalla no cambió."}`);
    }
    case "escribir": {
      const el = (a.objetivo ? await findSoon(a.objetivo, "campo") : null) ?? (a.objetivo ? null : (document.activeElement as HTMLElement | null));
      if (!el) return bad(`No encontré el campo «${a.objetivo}».`);
      setValue(el, a.texto ?? "");
      if (a.enter) key(el, "Enter");
      await sleep(400);
      return ok(`Escribí ${JSON.stringify((a.texto ?? "").slice(0, 120))}${a.enter ? " y pulsé Enter" : ""}.`);
    }
    case "tecla": {
      const el = (document.activeElement as HTMLElement | null) ?? document.body;
      key(el, a.texto ?? "Enter");
      await sleep(300);
      return ok(`Pulsé ${a.texto ?? "Enter"}.`);
    }
    case "scroll": {
      const dy = a.direccion === "arriba" ? -window.innerHeight * 0.8 : window.innerHeight * 0.8;
      if (a.objetivo) { const el = find(a.objetivo, "click"); if (!el) return bad(`No encontré «${a.objetivo}».`); el.scrollIntoView({ block: "center" }); }
      else window.scrollBy({ top: dy, behavior: "smooth" });
      await sleep(500);
      return ok("Moví la pantalla.");
    }
    case "esperar":
      await sleep(Math.min(Math.max(a.ms ?? 1000, 100), 8000));
      return ok(`Esperé ${a.ms ?? 1000} ms.`);
    case "navegar": {
      const ruta = a.ruta ?? "/";
      let target: URL;
      try { target = new URL(ruta, location.origin); } catch { return bad("Ruta no válida."); }
      if (target.origin !== location.origin) return bad("Solo puedo navegar dentro de depof.");
      target.searchParams.set("depof_view", "1");
      history.pushState({}, "", target.pathname + target.search + target.hash);
      window.dispatchEvent(new PopStateEvent("popstate"));
      await sleep(1200);
      return ok(`Abrí ${target.pathname}.`);
    }
    case "volver":
      history.back();
      await sleep(1000);
      return ok("Volví a la pantalla anterior.");
    case "leer":
      return ok("Leí la pantalla.");
    default:
      return bad(`Acción desconocida: ${a.tipo}.`);
  }
}

export function DepofViewBridge() {
  const [active, setActive] = useState(false);
  const [ask, setAsk] = useState<null | { resolve: (ok: boolean) => void; acciones: Accion[] }>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (window.parent === window || !new URLSearchParams(location.search).has("depof_view")) return;
    setActive(true);
    const post = (m: unknown) => window.parent.postMessage(m, "*");
    let lastUrl = "";
    const tick = setInterval(() => { if (location.href !== lastUrl) { lastUrl = location.href; post({ type: "depof-view:url", url: location.href, titulo: document.title }); } }, 400);
    let queue = Promise.resolve();
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      const m = e.data as { type?: string; id?: string; acciones?: Accion[] };
      if (m?.type !== "depof-view:run" || !Array.isArray(m.acciones)) return;
      const acciones = m.acciones.slice(0, 20);
      queue = queue.then(async () => {
        let allowed = false;
        try { allowed = localStorage.getItem(ALLOW_KEY) === "1"; } catch { /* sin almacenamiento */ }
        if (!allowed && acciones.length) {
          allowed = await new Promise<boolean>((resolve) => setAsk({ resolve, acciones }));
          setAsk(null);
          if (allowed) { try { localStorage.setItem(ALLOW_KEY, "1"); } catch { /* */ } }
        }
        if (!allowed) { post({ type: "depof-view:done", id: m.id, resultado: { resultado: "rechazado", motivo: "El usuario no permitió que la IA use depof en esta vista.", ...snapshot() } }); return; }
        const pasos: Paso[] = [];
        for (const [i, a] of acciones.entries()) {
          setBusy(`${a.tipo}${a.objetivo ? ` «${a.objetivo}»` : ""}`);
          const p = await run(a, i + 1).catch((err) => ({ n: i + 1, accion: a.tipo, ok: false, detalle: String(err?.message ?? err) }));
          pasos.push(p);
          post({ type: "depof-view:step", id: m.id, paso: p, url: location.href });
        }
        setBusy("");
        await sleep(300);
        post({ type: "depof-view:done", id: m.id, resultado: { resultado: pasos.every((p) => p.ok) ? "ok" : "con fallos", pasos, ...snapshot() } });
      });
    };
    window.addEventListener("message", onMsg);
    post({ type: "depof-view:ready", url: location.href, titulo: document.title });
    return () => { clearInterval(tick); window.removeEventListener("message", onMsg); };
  }, []);

  if (!active) return null;
  return (
    <>
      {busy && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 z-[9999] -translate-x-1/2 rounded-full border border-primary/40 bg-background/90 px-4 py-1.5 text-xs text-primary shadow-lg">
          Depof AI: {busy}
        </div>
      )}
      {ask && (
        <div className="fixed inset-0 z-[10000] grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg border bg-card p-4 text-sm">
            <p className="font-mono text-lg font-bold text-primary">depof</p>
            <p className="mt-2">La IA quiere usar depof en esta vista ({ask.acciones.length} acciones):</p>
            <ul className="mt-2 max-h-40 list-disc overflow-auto pl-5 text-muted-foreground">
              {ask.acciones.map((a, i) => <li key={i}>{a.tipo}{a.objetivo ? ` «${a.objetivo}»` : ""}{a.ruta ? ` ${a.ruta}` : ""}</li>)}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Podrá tocar botones y escribir como tú, con tu nombre de depof. Solo permítelo si tú le pediste esto.</p>
            <div className="mt-3 flex justify-end gap-2">
              <button className="rounded-md border px-3 py-1" onClick={() => ask.resolve(false)}>No</button>
              <button className="rounded-md bg-primary px-4 py-1 font-semibold text-primary-foreground" onClick={() => ask.resolve(true)}>Permitir</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
