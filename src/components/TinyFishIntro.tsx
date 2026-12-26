import { useEffect, useState } from "react";
import { TINYFISH_LOGO } from "@/lib/tinyfish";

const SEEN_KEY = "depof-tinyfish-intro-v1";
const LETTERS = ["D", "e", "p", "o", "f"];
const START = 1.4; // s: el título aparece primero
const STEP = 0.95; // s entre letra y letra (lento, para que llame la atención)
const FALL = 1.5; // s que tarda cada letra en caer y construirse
const LOGO_AT = START + STEP * (LETTERS.length - 1) + FALL; // tras completar la «f»

/** Pantalla completa de inicio: anuncio del acuerdo Depof × TinyFish. Se muestra una vez por navegador. */
export function TinyFishIntro() {
  const [open, setOpen] = useState(false);
  const [canClose, setCanClose] = useState(false);
  useEffect(() => {
    if (localStorage.getItem(SEEN_KEY)) return;
    setOpen(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setCanClose(true), reduce ? 0 : (LOGO_AT + 1.2) * 1000);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!open || !canClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter") close(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  });
  const close = () => { localStorage.setItem(SEEN_KEY, "1"); setOpen(false); };
  if (!open) return null;

  return (
    <div className="tf-intro fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-background px-6 text-center" role="dialog" aria-modal="true" aria-label="Depof y TinyFish">
      <style>{`
        .tf-intro__title { opacity: 0; animation: tf-title 1.2s cubic-bezier(.2,.8,.2,1) .2s forwards; }
        @keyframes tf-title { from { opacity: 0; transform: translateY(-24px); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
        .tf-intro__letter { display: inline-block; opacity: 0; color: transparent; -webkit-text-stroke: 2px var(--primary); transform: translateY(-120vh) rotate(-25deg);
          animation: tf-fall ${FALL}s cubic-bezier(.3,1.35,.5,1) forwards, tf-build .9s ease-out forwards; }
        @keyframes tf-fall { 0% { opacity: 0; transform: translateY(-120vh) rotate(-25deg) scale(1.3); } 15% { opacity: 1; } 70% { transform: translateY(6%) rotate(4deg) scale(.96); } 85% { transform: translateY(-3%) rotate(-1deg); } 100% { opacity: 1; transform: none; } }
        @keyframes tf-build { 0% { color: transparent; text-shadow: none; } 60% { color: color-mix(in oklch, var(--primary) 45%, transparent); } 100% { color: var(--primary); -webkit-text-stroke: 0 transparent; text-shadow: 0 0 28px color-mix(in oklch, var(--primary) 55%, transparent); } }
        .tf-intro__logo { opacity: 0; transform: translateX(60px) scale(.2) rotate(-40deg); animation: tf-swim 1.1s cubic-bezier(.3,1.5,.5,1) ${LOGO_AT}s forwards, tf-wiggle 2.4s ease-in-out ${LOGO_AT + 1.1}s infinite; }
        @keyframes tf-swim { to { opacity: 1; transform: none; } }
        @keyframes tf-wiggle { 0%,100% { transform: rotate(0) translateY(0); } 25% { transform: rotate(-6deg) translateY(-4px); } 75% { transform: rotate(5deg) translateY(3px); } }
        .tf-intro__go { animation: tf-title .8s ease-out forwards; }
        @media (prefers-reduced-motion: reduce) { .tf-intro__title, .tf-intro__letter, .tf-intro__logo, .tf-intro__go { animation: none !important; opacity: 1 !important; transform: none !important; color: var(--primary) !important; -webkit-text-stroke: 0 !important; } }
      `}</style>
      <p className="tf-intro__title max-w-xl text-xl font-semibold leading-snug sm:text-3xl">Hemos llegado a un acuerdo con TinyFish en Depof</p>
      <div className="mt-10 flex items-end justify-center gap-1 font-mono text-7xl font-bold leading-none sm:mt-14 sm:gap-2 sm:text-9xl" aria-label="Depof">
        {LETTERS.map((l, i) => (
          <span key={i} className="tf-intro__letter" aria-hidden="true" style={{ animationDelay: `${START + i * STEP}s, ${START + i * STEP + FALL * 0.55}s` }}>{l}</span>
        ))}
        <img src={TINYFISH_LOGO} alt="TinyFish" className="tf-intro__logo ml-2 size-16 object-contain sm:ml-4 sm:size-28" draggable={false} />
      </div>
      <div className="mt-14 h-12">
        {canClose && <button onClick={close} autoFocus className="tf-intro__go rounded-md bg-primary px-8 py-3 font-semibold text-primary-foreground">Continuar</button>}
      </div>
    </div>
  );
}
