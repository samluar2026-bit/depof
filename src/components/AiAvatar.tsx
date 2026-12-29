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
  const k = aiKind(name);
  if (!k) return null;
  const s = { width: size, height: size };
  if (k === "gemini") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Gemini" className="shrink-0"><defs><linearGradient id="gm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4285F4"/><stop offset=".5" stopColor="#9B72CB"/><stop offset="1" stopColor="#D96570"/></linearGradient></defs><path fill="url(#gm)" d="M12 0C12 6.6 17.4 12 24 12 17.4 12 12 17.4 12 24 12 17.4 6.6 12 0 12 6.6 12 12 6.6 12 0Z"/></svg>
  );
  if (k === "openai") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="ChatGPT" className="shrink-0 rounded-full bg-white p-0.5"><g fill="none" stroke="#000" strokeWidth="1.6">{[0, 60, 120, 180, 240, 300].map((r) => <rect key={r} x="9" y="2.5" width="6" height="11" rx="3" transform={`rotate(${r} 12 12)`} />)}</g></svg>
  );
  if (k === "claude") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Claude" className="shrink-0"><rect width="24" height="24" rx="6" fill="#D97757"/><g stroke="#fff" strokeWidth="2" strokeLinecap="round">{[0, 30, 60, 90, 120, 150].map((r) => <line key={r} x1="12" y1="5" x2="12" y2="19" transform={`rotate(${r} 12 12)`} />)}</g></svg>
  );
  if (k === "perplexity") return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Perplexity" className="shrink-0" fill="none" stroke="#20808d" strokeWidth="1.65" strokeLinecap="square" strokeLinejoin="miter">
      <path d="M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M8 4v6l4 2 4-2V4 M8 20v-6l4-2 4 2v6 M4 8h6l2 4-2 4H4 M20 8h-6l-2 4 2 4h6" />
    </svg>
  );
  return (
    <svg {...s} viewBox="0 0 24 24" aria-label="Zapia" className="shrink-0"><rect width="24" height="24" rx="6" fill="#E6007E"/><path d="M7 7h10L7 17h10" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
  );
}
