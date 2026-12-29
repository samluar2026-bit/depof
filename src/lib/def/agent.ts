// Bucle de trabajo de Def: el modelo decide los pasos, la web ejecuta las herramientas.
import { runTool, type Args, type AuthRequest, type ToolCtx } from "@/lib/def/tools";
import type { AiImage } from "@/lib/depofImages";

export const DEF_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-def";
const APIKEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";
export const DEF_MAX_STEPS = 80;
const BASE_TOKENS = 4096;

export type StepStatus = "running" | "done" | "error" | "paused" | "denied";
export type DefStep = {
  id: string;
  kind: "thinking" | "tool" | "auth" | "note" | "wait";
  title: string;
  icon: string;
  status: StepStatus;
  detail?: string;
  text?: string;
  startedAt: number;
  endedAt?: number;
};
export type DefLimits = {
  limitRequests: number | null; remainingRequests: number | null;
  limitTokens: number | null; remainingTokens: number | null;
  resetRequests: string | null; resetTokens: string | null; retryAfter?: number | null;
};
type ChatMsg = { role: "user" | "assistant" | "tool"; content: string; tool_calls?: ToolCall[]; tool_call_id?: string };
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export type RunEvents = {
  step: (step: DefStep) => void;
  limits: (limits: DefLimits) => void;
  tokens: (total: number) => void;
  image?: (image: AiImage) => void;
};

const uid = () => Math.random().toString(36).slice(2, 10);

class Paused extends Error { constructor() { super("paused"); } }

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Paused());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => { if (timer !== undefined) clearTimeout(timer); signal.removeEventListener("abort", onAbort); };
    const onAbort = () => { cleanup(); reject(new Paused()); };
    const tick = () => {
      if (signal.aborted) return onAbort();
      const remaining = endAt - Date.now();
      if (remaining <= 0) { cleanup(); resolve(); return; }
      timer = setTimeout(tick, Math.min(remaining, 2_000_000_000));
    };
    const endAt = Date.now() + Math.max(0, ms);
    signal.addEventListener("abort", onAbort, { once: true });
    tick();
  });
}

// "14m24s", "44.9s", "2h1m" → segundos
export function parseReset(value: string | null | undefined): number | null {
  if (!value) return null;
  let total = 0; let found = false;
  for (const m of value.matchAll(/([\d.]+)\s*(ms|h|m|s)/g)) {
    found = true;
    const n = Number(m[1]);
    total += m[2] === "h" ? n * 3600 : m[2] === "m" ? n * 60 : m[2] === "ms" ? n / 1000 : n;
  }
  return found ? total : null;
}

// Recorta resultados viejos para no gastar la cuota de tokens por minuto.
function compact(messages: ChatMsg[], keepFull: number) {
  let seen = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role !== "tool") continue;
    seen++;
    if (seen > keepFull && m.content.length > 400) m.content = m.content.slice(0, 380) + "…(resultado antiguo recortado)";
  }
  for (let i = 0; i < messages.length - 2; i++) {
    const m = messages[i]!;
    if ((m.role === "user" || m.role === "assistant") && !m.tool_calls && m.content.length > 500) {
      m.content = m.content.slice(0, 480) + "…(mensaje anterior resumido)";
    }
    if (m.role === "assistant" && m.tool_calls) {
      for (const c of m.tool_calls) if (c.function.arguments.length > 1000) c.function.arguments = JSON.stringify({ nota: "argumentos largos recortados", ...pickSmall(c.function.arguments) });
    }
  }
}
function pickSmall(raw: string) {
  try { const o = JSON.parse(raw); const out: Record<string, unknown> = {}; for (const [k, v] of Object.entries(o)) if (typeof v !== "string" || v.length < 200) out[k] = v; return out; } catch { return {}; }
}

async function callModel(messages: ChatMsg[], opts: { userName: string; maxTokens: number; final?: boolean; signal: AbortSignal }) {
  const response = await fetch(DEF_URL, {
    method: "POST",
    signal: opts.signal,
    headers: { "Content-Type": "application/json", apikey: APIKEY },
    body: JSON.stringify({ messages, userName: opts.userName, now: new Date().toLocaleString("es"), maxTokens: opts.maxTokens, final: opts.final === true }),
  });
  const data = await response.json().catch(() => ({ error: "Respuesta no válida del servidor" }));
  return { status: response.status, data };
}

export async function getModelStatus(): Promise<{ configured: boolean; keyValid?: boolean; model: string; available?: boolean }> {
  const r = await fetch(DEF_URL, { headers: { apikey: APIKEY } });
  return r.json();
}

export async function runDef(input: {
  userName: string;
  history: { role: "user" | "assistant"; content: string }[];
  prompt: string;
  grants: Set<string>;
  startedAt: number;
  signal: AbortSignal;
  on: RunEvents;
  authorize: (req: AuthRequest) => Promise<boolean>;
  /** Tokens por respuesta elegidos en el Plan Pro (256-16384). */
  baseTokens?: number;
}): Promise<{ text: string; paused: boolean; error?: string; tokens: number }> {
  const { on, signal } = input;
  // Borrar y publicar se autorizan de nuevo en cada petición; el acceso al espacio se recuerda.
  for (const g of [...input.grants]) if (!g.startsWith("acceso_espacio:")) input.grants.delete(g);
  const recentHistory = input.history.slice(-6).map((m) => ({ ...m, content: m.content.slice(-1200) }));
  const messages: ChatMsg[] = [...recentHistory, { role: "user", content: input.prompt.slice(0, 4000) }];
  const ctx: ToolCtx = { userName: input.userName, startedAt: input.startedAt, grants: input.grants, authorize: input.authorize, onImage: input.on.image };
  let tokens = 0;
  let steps = 0;
  let current: DefStep | null = null;
  const emit = (s: DefStep) => { if (s.status === "running") current = s; on.step({ ...s }); };
  const finish = (s: DefStep, status: StepStatus, detail?: string) => { s.status = status; s.endedAt = Date.now(); if (detail !== undefined) s.detail = detail; emit(s); if (current?.id === s.id) current = null; };

  try {
    const startTokens = Math.max(256, Math.min(16384, input.baseTokens ?? BASE_TOKENS));
    let maxTokens = startTokens;
    let tooLongRetries = 0;
    let toolFails = 0;
    let finalMode = false;
    let quotaWaitStep: DefStep | null = null;
    const waitForQuota = async (waitSeconds: number) => {
      if (!quotaWaitStep) {
        quotaWaitStep = {
          id: uid(), kind: "wait", title: "Esperando cuota del modelo", icon: "reloj",
          status: "running", startedAt: Date.now(),
          detail: `Esperando cuota del modelo (${waitSeconds}s)`,
        };
      } else {
        quotaWaitStep.status = "running";
        quotaWaitStep.endedAt = undefined;
        quotaWaitStep.detail = `Esperando cuota del modelo (${waitSeconds}s)`;
      }
      emit(quotaWaitStep);
      await sleep(waitSeconds * 1000, signal);
    };
    while (true) {
      if (signal.aborted) throw new Paused();
      const { status, data } = await callModel(messages, { userName: input.userName, maxTokens, final: finalMode, signal });
      if (data?.limits) on.limits(data.limits);

      if (status === 429 && !data?.daily) {
        const wait = Number(data?.limits?.retryAfter) || parseReset(data?.limits?.resetTokens) || parseReset(data?.limits?.resetRequests);
        if (!wait || wait <= 0) {
          return { text: "", paused: false, error: data?.error || "El modelo no indicó cuándo se restablece la cuota. Detuve los reintentos para evitar un ciclo infinito.", tokens };
        }
        await waitForQuota(Math.ceil(wait));
        continue;
      }
      if (status === 429 && data?.daily) {
        const waitSeconds = parseReset(data?.limits?.resetRequests);
        if (!waitSeconds || waitSeconds <= 0) {
          return { text: "", paused: false, error: data?.error || "La cuota diaria está agotada y el proveedor no indicó cuándo se restablece.", tokens };
        }
        await waitForQuota(Math.ceil(waitSeconds));
        continue;
      }
      if (status === 413 && data?.code === "TOO_LARGE") {
        const wait = Number(data?.limits?.retryAfter) || parseReset(data?.limits?.resetTokens);
        if (!wait || wait <= 0) {
          return { text: "", paused: false, error: data?.error || "El proveedor rechazó la petición por cuota de tokens, pero no indicó cuándo reintentar.", tokens };
        }
        await waitForQuota(Math.ceil(wait));
        continue;
      }
      if (status === 413 && data?.code === "TOO_LONG" && tooLongRetries < 1) {
        tooLongRetries++;
        compact(messages, 2);
        continue;
      }
      if (status !== 200) {
        if (quotaWaitStep) {
          finish(quotaWaitStep, "error", "El proveedor no recuperó la cuota; no seguiré reintentando en bucle.");
          quotaWaitStep = null;
        }
        return { text: "", paused: false, error: data?.error || `Error ${status}`, tokens };
      }
      if (quotaWaitStep) {
        finish(quotaWaitStep, "done", "Cuota recuperada, sigo");
        quotaWaitStep = null;
      }
      if (data.toolUseFailed) {
        if (++toolFails > 3) return { text: "", paused: false, error: "El modelo no logró llamar bien a las herramientas.", tokens };
        messages.push({ role: "user", content: "(Sistema) Tu última llamada a herramienta tenía un formato inválido. Inténtalo de nuevo con JSON válido." });
        continue;
      }
      tooLongRetries = 0;
      tokens += Number(data.usage?.total_tokens) || 0;
      on.tokens(tokens);

      const msg = data.message as { content: string; reasoning: string; tool_calls: ToolCall[] };
      if (data.finish_reason === "length") {
        // Una respuesta truncada nunca debe ejecutar llamadas a herramientas.
        // Repetimos el mismo paso con más espacio hasta el límite admitido por el servidor.
        if (maxTokens < 16384) {
          maxTokens = Math.min(16384, maxTokens * 2);
          continue;
        }
        return { text: "", paused: false, error: "La respuesta quedó incompleta incluso con el máximo de tokens. No ejecuté los cambios parciales.", tokens };
      }
      maxTokens = startTokens;

      if (msg.reasoning?.trim()) {
        const s: DefStep = { id: uid(), kind: "thinking", title: "Pensamiento", icon: "cerebro", status: "done", text: msg.reasoning.trim(), startedAt: Date.now(), endedAt: Date.now() };
        emit(s);
      }
      const calls = (msg.tool_calls ?? []).slice(0, 8);
      if (!calls.length) return { text: (msg.content || "").trim() || "Listo (•‿•)", paused: false, tokens };

      if (msg.content?.trim()) emit({ id: uid(), kind: "note", title: msg.content.trim(), icon: "rayo", status: "done", startedAt: Date.now(), endedAt: Date.now() });
      messages.push({ role: "assistant", content: msg.content || "", tool_calls: calls });

      for (const call of calls) {
        if (signal.aborted) throw new Paused();
        let args: Args = {};
        try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* argumentos inválidos */ }
        const isAuth = call.function.name === "solicitar_autorizacion";
        const s: DefStep = {
          id: uid(), kind: isAuth ? "auth" : "tool",
          title: isAuth ? "Def te ha dado una tarjeta de autorización" : (typeof args.titulo_paso === "string" && args.titulo_paso.trim()) || call.function.name.replace(/_/g, " "),
          icon: (typeof args.icono === "string" && args.icono) || (isAuth ? "escudo" : "herramienta"),
          status: "running", startedAt: Date.now(),
        };
        emit(s);
        steps++;
        const out = await runTool(call.function.name, args, ctx);
        if (signal.aborted && isAuth) throw new Paused();
        finish(s, out.denied ? "denied" : out.ok ? "done" : "error", out.summary);
        let content = JSON.stringify(out.result);
        if (content.length > 6000) content = content.slice(0, 6000) + "…(resultado recortado para respetar la cuota del modelo)";
        messages.push({ role: "tool", tool_call_id: call.id, content });
      }
      compact(messages, 4);
      if (steps >= DEF_MAX_STEPS && !finalMode) {
        finalMode = true;
        messages.push({ role: "user", content: "(Sistema) Llegaste al máximo de 80 pasos. Da ya tu respuesta final con lo que hiciste y lo que falta." });
      }
    }
  } catch (error) {
    const aborted = error instanceof Paused || (error instanceof DOMException && error.name === "AbortError") || signal.aborted;
    if (aborted) {
      const last = current as DefStep | null;
      if (last) { last.title = "Se pausó"; last.icon = "reloj"; finish(last, "paused"); }
      else emit({ id: uid(), kind: "note", title: "Se pausó", icon: "reloj", status: "paused", startedAt: Date.now(), endedAt: Date.now() });
      return { text: "Vale, me detengo aquí (・_・;) Lo que ya hice se queda guardado. Cuando quieras, dime y sigo.", paused: true, tokens };
    }
    return { text: "", paused: false, error: error instanceof Error ? error.message : "Error desconocido", tokens };
  }
}
