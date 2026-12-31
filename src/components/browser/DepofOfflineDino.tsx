import { useEffect, useRef, useState } from "react";

/** true mientras el navegador tiene conexión. */
export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

const INK = "#535353";
// Dinosaurio en píxeles (20×22), 1 = pixel pintado. Dos patas para la animación.
const DINO = [
  "           ######## ",
  "          ##########",
  "          ## #######",
  "          ##########",
  "          ##########",
  "          #####     ",
  "          ########  ",
  "#        #####      ",
  "#      #######      ",
  "##   ##########     ",
  "###  ######### #    ",
  "##############      ",
  " #############      ",
  "  ###########       ",
  "   #########        ",
  "    #######         ",
];
const LEGS_A = ["     ###  ##        ", "     ##    #        ", "     #     ##       "];
const LEGS_B = ["     ##   ###       ", "     ##     #       ", "      #     ##      "];
const PX = 2;

function drawSprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number) {
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === "#") ctx.fillRect(x + c * PX, y + r * PX, PX, PX); });
}

/** Juego del dinosaurio: espacio, ↑ o toque para saltar. */
function DinoGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const W = canvas.width, H = canvas.height, GROUND = H - 14, DINO_H = (DINO.length + 3) * PX;
    const hi = Number(localStorage.getItem("depof-dino-hi") || 0);
    let state: "idle" | "run" | "over" = "idle";
    let y = 0, vy = 0, speed = 6, score = 0, best = hi, frame = 0, nextCactus = 60, raf = 0;
    let cacti: { x: number; w: number; h: number }[] = [];
    let clouds = [{ x: 120, y: 30 }, { x: 420, y: 18 }];
    const reset = () => { y = 0; vy = 0; speed = 6; score = 0; cacti = []; nextCactus = 60; state = "run"; };
    const jump = () => { if (state !== "run") { reset(); return; } if (y === 0) vy = 11; };
    const onKey = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); jump(); } };
    window.addEventListener("keydown", onKey);
    canvas.addEventListener("pointerdown", jump);
    const loop = () => {
      frame++;
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = INK;
      // Suelo y nubes
      ctx.fillRect(0, GROUND, W, 1);
      for (let i = 0; i < W; i += 23) ctx.fillRect((i - (frame * (state === "run" ? speed : 0)) % 23 + W) % W, GROUND + 4 + (i % 3), 2, 1);
      ctx.fillStyle = "#d4d4d4";
      for (const c of clouds) { if (state === "run") c.x -= 0.6; if (c.x < -50) c.x = W + Math.random() * 100; ctx.fillRect(c.x, c.y, 40, 8); ctx.fillRect(c.x + 8, c.y - 6, 22, 6); }
      ctx.fillStyle = INK;
      if (state === "run") {
        vy -= 0.75; y = Math.max(0, y + vy); if (y === 0) vy = 0;
        score += 0.15; speed = 6 + score / 120;
        if (--nextCactus <= 0) { const big = Math.random() < 0.4; cacti.push({ x: W, w: big ? 16 : 10, h: big ? 34 : 24 }); nextCactus = 45 + Math.random() * 60; }
        cacti.forEach((c) => (c.x -= speed)); cacti = cacti.filter((c) => c.x > -30);
      }
      for (const c of cacti) { ctx.fillRect(c.x, GROUND - c.h, c.w, c.h); ctx.fillRect(c.x - 5, GROUND - c.h + 10, 5, 3); ctx.fillRect(c.x - 5, GROUND - c.h + 4, 3, 8); ctx.fillRect(c.x + c.w, GROUND - c.h + 14, 5, 3); ctx.fillRect(c.x + c.w + 2, GROUND - c.h + 7, 3, 9); }
      const dx = 30, dy = GROUND - DINO_H - y;
      drawSprite(ctx, DINO, dx, dy);
      drawSprite(ctx, state === "run" && y === 0 && Math.floor(frame / 6) % 2 ? LEGS_B : LEGS_A, dx, dy + DINO.length * PX);
      if (state === "over") { ctx.fillStyle = "#fff"; ctx.fillRect(dx + 26, dy + 4, PX * 1.5, PX * 1.5); ctx.fillStyle = INK; }
      if (state === "run") {
        const hit = cacti.some((c) => c.x < dx + 34 && c.x + c.w > dx + 6 && GROUND - c.h < dy + DINO_H - 4);
        if (hit) { state = "over"; best = Math.max(best, Math.floor(score)); localStorage.setItem("depof-dino-hi", String(best)); }
      }
      ctx.font = "bold 12px ui-monospace, monospace"; ctx.textAlign = "right";
      ctx.fillText(`HI ${String(best).padStart(5, "0")}  ${String(Math.floor(score)).padStart(5, "0")}`, W - 6, 16);
      ctx.textAlign = "center";
      if (state === "over") { ctx.font = "bold 14px ui-monospace, monospace"; ctx.fillText("G A M E   O V E R", W / 2, 40); ctx.font = "12px ui-monospace, monospace"; ctx.fillText("Toca o pulsa espacio para jugar otra vez", W / 2, 60); }
      if (state === "idle") { ctx.font = "12px ui-monospace, monospace"; ctx.fillText("Pulsa espacio o toca para jugar", W / 2, 40); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); canvas.removeEventListener("pointerdown", jump); };
  }, []);
  return <canvas ref={canvasRef} width={600} height={150} className="w-full max-w-[600px] cursor-pointer touch-none select-none" aria-label="Juego del dinosaurio: pulsa espacio o toca para saltar" role="img" />;
}

/** Página «Sin conexión» estilo Google Chrome, con el juego del dinosaurio arriba. */
export function DepofOfflinePage({ onRetry, code = "ERR_INTERNET_DISCONNECTED" }: { onRetry?: () => void; code?: string }) {
  const [details, setDetails] = useState(false);
  return (
    <div className="depof-offline flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-white px-6 pb-10 pt-[8vh] text-[#202124]">
      <div className="w-full max-w-[600px]">
        <DinoGame />
        <h1 className="mt-8 text-2xl font-normal">No hay conexión a Internet</h1>
        <p className="mt-4 text-[15px] text-[#5f6368]">Prueba a:</p>
        <ul className="mt-1 list-disc space-y-1 pl-8 text-[15px] text-[#5f6368]">
          <li>Comprobar los cables de red, el módem y el router</li>
          <li>Volver a conectarte a la red Wi-Fi</li>
          <li>Ejecutar el diagnóstico de red de tu dispositivo</li>
        </ul>
        <p className="mt-5 font-mono text-xs uppercase text-[#5f6368]">{code}</p>
        {details && (
          <p className="mt-4 text-sm text-[#5f6368]">Depof Browser no puede mostrar la página porque tu dispositivo no está conectado a Internet. Cuando vuelva la conexión, la página se abrirá sola.</p>
        )}
        <div className="mt-8 flex items-center justify-between gap-3">
          <button onClick={() => setDetails((d) => !d)} className="rounded-md px-3 py-2 text-sm font-medium text-[#1a73e8] hover:bg-[#f1f3f4]">{details ? "Ocultar detalles" : "Detalles"}</button>
          {onRetry && <button onClick={onRetry} className="rounded-md bg-[#1a73e8] px-5 py-2 text-sm font-medium text-white hover:bg-[#1765cc]">Volver a cargar</button>}
        </div>
      </div>
    </div>
  );
}
