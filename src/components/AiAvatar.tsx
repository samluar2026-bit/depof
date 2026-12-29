import { useId } from "react";

export type AiKind = "zapia" | "claude" | "openai" | "gemini" | "perplexity";

export function aiKind(name: string | null | undefined): AiKind | null {
  const n = (name ?? "").trim().toLowerCase();
  if (n === "zapia") return "zapia";
  if (n === "claude") return "claude";
  if (n === "chatgpt" || n === "openai") return "openai";
  if (n === "gemini") return "gemini";
  if (n === "perplexity") return "perplexity";
  return null;
}

export function AiAvatar({ name, size = 20 }: { name: string | null | undefined; size?: number }) {
  const gradientId = `gemini-gradient-${useId().replace(/:/g, "")}`;
  const k = aiKind(name);
  if (!k) return null;
  const s = { width: size, height: size };
  if (k === "gemini") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Gemini" className="shrink-0"><defs><linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4285F4"/><stop offset=".5" stopColor="#9B72CB"/><stop offset="1" stopColor="#D96570"/></linearGradient></defs><path fill={`url(#${gradientId})`} d="M12 0C12 6.6 17.4 12 24 12 17.4 12 12 17.4 12 24 12 17.4 6.6 12 0 12 6.6 12 12 6.6 12 0Z"/></svg>
  );
  if (k === "openai") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="ChatGPT" className="shrink-0 rounded-full bg-white p-0.5"><g fill="none" stroke="#000" strokeWidth="1.6">{[0, 60, 120, 180, 240, 300].map((r) => <rect key={r} x="9" y="2.5" width="6" height="11" rx="3" transform={`rotate(${r} 12 12)`} />)}</g></svg>
  );
  if (k === "claude") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Claude" className="shrink-0"><rect width="24" height="24" rx="6" fill="#D97757"/><g stroke="#fff" strokeWidth="2" strokeLinecap="round">{[0, 30, 60, 90, 120, 150].map((r) => <line key={r} x1="12" y1="5" x2="12" y2="19" transform={`rotate(${r} 12 12)`} />)}</g></svg>
  );
  if (k === "perplexity") return (
    <img {...s} src="https://www.perplexity.ai/favicon.svg" alt="Perplexity" className="shrink-0 rounded-full object-contain" loading="lazy" />
  );
  return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Zapia" className="shrink-0"><rect width="24" height="24" rx="6" fill="#E6007E"/><path d="M7 7h10L7 17h10" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
  );
}
