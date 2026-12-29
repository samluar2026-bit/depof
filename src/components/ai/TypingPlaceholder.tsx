// Placeholder animado tipo terminal: escribe ideas al azar letra por letra (h|o|l|a…), las borra y sigue.
import { useEffect, useState } from "react";

export function TypingPlaceholder({ phrases, show, className = "" }: { phrases: string[]; show: boolean; className?: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!show || !phrases.length) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let last = -1;
    const pick = () => { let i = Math.floor(Math.random() * phrases.length); if (phrases.length > 1 && i === last) i = (i + 1) % phrases.length; last = i; return phrases[i]!; };
    const type = (phrase: string, n: number) => {
      if (!alive) return;
      setText(phrase.slice(0, n));
      if (n < phrase.length) timer = setTimeout(() => type(phrase, n + 1), 38 + Math.random() * 70);
      else timer = setTimeout(() => erase(phrase, phrase.length), 1600);
    };
    const erase = (phrase: string, n: number) => {
      if (!alive) return;
      setText(phrase.slice(0, n));
      if (n > 0) timer = setTimeout(() => erase(phrase, n - 1), 18);
      else timer = setTimeout(() => type(pick(), 1), 350);
    };
    timer = setTimeout(() => type(pick(), 1), 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [show, phrases]);
  if (!show) return null;
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute select-none overflow-hidden whitespace-nowrap font-mono opacity-40 ${className}`}>
      {text}<span className="dpi-caret">|</span>
    </span>
  );
}
