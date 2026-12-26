// Depof × TinyFish: llama a la Edge Function depof-tinyfish (la clave de TinyFish vive allí).
export const TINYFISH_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-tinyfish";
export const TINYFISH_LOGO = "/tinyfish.png";

export type AgentEvent =
  | { type: "step"; text: string }
  | { type: "live"; url: string }
  | { type: "refuse"; message: string }
  | { type: "result"; ok: boolean; summary: string; errors: string[]; url: string };

export async function tinyfishStatus(): Promise<{ configured: boolean }> {
  const res = await fetch(TINYFISH_FN);
  return res.ok ? res.json() : { configured: false };
}

/** Envía un mensaje al agente y entrega cada evento según llega (NDJSON o JSON único). */
export async function runTinyFishAgent(spaceId: string, message: string, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) {
  const res = await fetch(TINYFISH_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "agent", space_id: spaceId, message }), ...(signal ? { signal } : {}) });
  if (!res.body) throw new Error("Sin respuesta de TinyFish.");
  if ((res.headers.get("content-type") ?? "").includes("application/json")) { const data = await res.json(); if (data.error) throw new Error(data.error); onEvent(data); return; }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
  while (true) {
    const { value, done } = await reader.read(); if (done) break; buf += value;
    let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) try { onEvent(JSON.parse(line)); } catch { /* línea incompleta */ } }
  }
}

export type BrowserShot = { url: string; title: string; image: string; width: number; height: number };
export type BrowserOp = { op: "shot" } | { op: "goto"; url: string } | { op: "click"; x: number; y: number } | { op: "type"; text: string } | { op: "key"; key: string } | { op: "scroll"; dy: number } | { op: "back" } | { op: "forward" } | { op: "reload" };

async function post<T>(body: Record<string, unknown>): Promise<T & { error?: string; closed?: boolean }> {
  const res = await fetch(TINYFISH_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ error: "Respuesta no válida de TinyFish." }));
}
export const browserStart = (spaceId: string, url?: string) => post<BrowserShot & { session: string }>({ action: "browser_start", space_id: spaceId, url });
export const browserAct = (spaceId: string, session: string, op: BrowserOp) => post<BrowserShot>({ action: "browser", space_id: spaceId, session, op });
export const browserStop = (spaceId: string, session: string) => post<{ ok: boolean }>({ action: "browser_stop", space_id: spaceId, session });
