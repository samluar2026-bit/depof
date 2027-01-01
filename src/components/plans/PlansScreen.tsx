import { useEffect, useState } from "react";
import { Check, Crown, Loader2, Sparkles, X, Zap } from "lucide-react";
import type { useDepofPlan } from "@/lib/depofPlan";
import { getGlobalPromoCountdown } from "@/lib/depofPlan.functions";
import { GOOD_WEB_SCORE, PRO_PRICE_DPS } from "@/lib/depofRank";
import proChristmasImage from "@/assets/pro-christmas.webp";
import { DepofRocketSky } from "@/components/christmas/DepofRocket";
import { ChristmasGarland } from "@/components/christmas/ChristmasGarland";

type Plan = ReturnType<typeof useDepofPlan>;

const FREE = [
  "Desbloquearás todo de Depof",
  "Agentes Def y Agente con tokens normales",
  "Publicaciones un poco más lentas (10 segundos)",
  "Marca de agua «Creado por… · desarrollado por Depof» en la vista previa y al publicar",
  "Guardar hasta 10 backends de Supabase por espacio",
];
const PRO = [
  "Rendimiento extra en Depof",
  "6 GB",
  "Elegir tokens en los agentes Def y Agente según tu tarea",
  "Escribir código más rápido",
  "Publicar más rápido: de 10 a 2 segundos",
  "700 objetos Pro extremadamente profesionales en Depof Design",
  "Crear tu propia marca de agua: cambia el texto y el icono",
  "Quitar la marca de agua de la vista previa y de tus webs publicadas",
  "Guardar hasta 20 backends de Supabase por espacio",
];

export function PlansScreen({ plan, onClose, onOpenTop }: { plan: Plan; onClose: () => void; onOpenTop: () => void }) {
  const { account, isPro, loading, error, buyPro } = plan;
  const balance = account?.balance ?? 0;
  const missing = Math.max(0, PRO_PRICE_DPS - balance);
  const [promoSeconds, setPromoSeconds] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    void getGlobalPromoCountdown().then(({ expiresAt }) => {
      if (!active) return;
      const end = Date.parse(expiresAt);
      const update = () => setPromoSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
      update();
      timer = window.setInterval(update, 1000);
    }).catch(() => {
      if (active) setPromoSeconds(0);
    });
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);
  const promoTime = `${String(Math.floor(promoSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((promoSeconds % 3600) / 60)).padStart(2, "0")}:${String(promoSeconds % 60).padStart(2, "0")}`;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="plans-title" className="depof-screen fixed inset-0 z-50 overflow-y-auto bg-background text-foreground">
      <div className="depof-screen__aurora" aria-hidden="true" />
      <button onClick={onClose} className="fixed right-4 top-4 z-10 rounded-full border bg-card/80 p-2 text-muted-foreground backdrop-blur hover:text-foreground" aria-label="Cerrar planes"><X className="size-5" /></button>
      <div className="relative mx-auto max-w-5xl px-5 pb-16 pt-16 sm:pt-20">
        <div className="depof-rise text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"><Crown className="size-3.5" /> Planes de Depof</span>
          <h1 id="plans-title" className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">Elige cómo quieres crear</h1>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">El Plan Pro no se paga con dinero: se consigue con <b className="text-primary">DPS</b>, los puntos que ganas creando, mejorando y manteniendo actualizadas tus webs.</p>
        </div>

        <div className="depof-rise depof-plans-banner mt-8" style={{ animationDelay: "60ms" }} role="img" aria-label="Pueblo navideño de noche con un árbol de Navidad iluminado">
          <img src={proChristmasImage} alt="" aria-hidden="true" />
          <DepofRocketSky count={4} />
          <div className="absolute inset-x-0 top-0"><ChristmasGarland bulbs={40} /></div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <section className="depof-rise rounded-3xl border bg-card p-6 sm:p-8" style={{ animationDelay: "120ms" }} aria-labelledby="plan-free">
            <div className="flex items-center justify-between">
              <h2 id="plan-free" className="text-2xl font-bold">Plan Free</h2>
              {!isPro && <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">Tu plan</span>}
            </div>
            <p className="mt-2 text-muted-foreground">Potente, pero menos ágil.</p>
            <p className="mt-6 font-mono text-4xl font-bold">0 <span className="text-base font-semibold text-muted-foreground">DPS</span></p>
            <ul className="mt-6 space-y-3 text-sm">
              {FREE.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{f}</li>)}
            </ul>
          </section>

          <section className="depof-rise depof-pro-card depof-pro-holiday relative overflow-hidden rounded-3xl border border-amber-400/70 bg-card p-6 sm:p-8" style={{ animationDelay: "240ms" }} aria-labelledby="plan-pro">
            <div className="depof-pro-card__shine" aria-hidden="true" />
            <div className="depof-pro-holiday__hero" role="img" aria-label="Imagen navideña de la oferta Pro" >
              <img src={proChristmasImage} alt="" aria-hidden="true" className="depof-pro-holiday__image" /><div className="depof-pro-holiday__overlay" aria-hidden="true" /><DepofRocketSky count={3} />
              <span className="depof-pro-holiday__badge">60% DE DESCUENTO!!!!</span>
              <span className="depof-pro-holiday__timer">Tiempo limitado: {promoTime}</span>
            </div>
            <div className="depof-pro-holiday__gold" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
            <div className="relative flex items-center justify-between">
              <h2 id="plan-pro" className="flex items-center gap-2 text-2xl font-bold text-primary"><Sparkles className="size-5" /> Plan Pro</h2>
              {isPro && <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Tu plan</span>}
            </div>
            <p className="relative mt-2 text-muted-foreground">Más potente y para webs que necesitan flexibilidad.</p>
            <p className="relative mt-2 text-sm font-bold text-amber-400">¡Oferta especial por Navidad!</p>
            <p className="relative mt-6 font-mono text-4xl font-bold text-amber-300">{PRO_PRICE_DPS} <span className="text-base font-semibold text-muted-foreground">DPS</span></p>
            <p className="relative mt-6 text-xs font-semibold uppercase tracking-wider text-primary">Desbloquearás</p>
            <ul className="relative mt-3 space-y-3 text-sm">
              {PRO.map((f) => <li key={f} className="flex gap-2"><Zap className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>)}
            </ul>
            <p className="relative mt-3 text-center text-sm font-semibold text-amber-300">¡Por Navidad!</p>
            <div className="relative mt-7">
              {isPro ? (
                <p className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-center text-sm font-semibold text-primary">¡Ya tienes el Plan Pro!</p>
              ) : (
                <>
                  <button onClick={() => void buyPro()} disabled={loading || missing > 0} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50">
                    {loading ? <Loader2 className="size-4 animate-spin" /> : <Crown className="size-4" />}
                    {missing > 0 ? `Te faltan ${missing} DPS` : `Comprar por ${PRO_PRICE_DPS} DPS`}
                  </button>
                  <p className="mt-2 text-center text-xs text-muted-foreground">Tienes {balance} DPS</p>
                </>
              )}
              {error && <p role="alert" className="mt-2 text-center text-sm text-red-400">{error}</p>}
            </div>
          </section>
        </div>

        <section className="depof-rise mt-8 rounded-3xl border bg-card/70 p-6" style={{ animationDelay: "360ms" }} aria-labelledby="dps-how">
          <h2 id="dps-how" className="text-lg font-bold">¿Cómo consigo DPS?</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Depof revisa todas las webs de tus espacios y les pone una nota de 0 a 100: página principal, título, descripción, adaptación a móvil, estilos, interactividad, contenido, estructura, imágenes con texto alternativo, publicación, organización y mejoras o actualizaciones guardadas. También puedes ganar puntos mejorando una web que ya existe, no necesitas crear otra. Cada web con nota de {GOOD_WEB_SCORE} o más te da la mitad de su nota en DPS. Las actualizaciones suman hasta 5 puntos adicionales dentro de la nota, con rendimiento decreciente para evitar acumular puntos guardando cambios repetidos sin límite. Una web de 100 puntos da 50 DPS.
          </p>
          <button onClick={onOpenTop} className="mt-4 rounded-lg border px-4 py-2 text-sm font-semibold hover:border-primary">Ver el TOP en el Mundo</button>
        </section>
      </div>
    </div>
  );
}

export function DpsBar({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const { account, isPro } = plan;
  const balance = account?.balance ?? 0;
  const pct = Math.min(100, Math.round((balance / PRO_PRICE_DPS) * 100));
  return (
    <section className="mb-6 rounded-2xl border bg-card p-4 sm:p-5" aria-label="Tus DPS">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-2xl font-bold text-primary">{account ? balance : "…"}</span>
          <span className="text-sm font-semibold">DPS te quedan</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isPro ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{isPro ? "Plan Pro" : "Plan Free"}</span>
        </div>
        <button onClick={onOpen} className="text-sm font-semibold text-primary hover:underline">{isPro ? "Ver planes" : `Pro por ${PRO_PRICE_DPS} DPS`}</button>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={PRO_PRICE_DPS} aria-valuenow={Math.min(balance, PRO_PRICE_DPS)} aria-label="DPS para el Plan Pro">
        <div className="depof-dps-fill h-full rounded-full bg-primary" style={{ width: `${isPro ? 100 : pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {isPro ? "Ya tienes el Plan Pro. Sigue creando, mejorando y actualizando tus webs para subir en el TOP." : account ? `${account.earned} DPS ganados con tus webs${account.duoEarned ? ` (${account.duoEarned} por tus Duos ❤️)` : ""}${account.spent ? ` · ${account.spent} gastados` : ""}. Crea, mejora y mantén actualizadas tus webs para conseguir más.` : "Calculando tus DPS…"}
      </p>
    </section>
  );
}
