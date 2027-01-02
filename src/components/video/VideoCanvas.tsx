import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { DEVICES, videoEngine, type Storyboard, type VideoDevice } from "@/lib/depofVideo";

export type VideoCanvasHandle = { canvas: HTMLCanvasElement | null };

/** Reproduce un guion con el motor de Depof: imagen, subtítulos y (si sound) música y voz. */
export const VideoCanvas = forwardRef<VideoCanvasHandle, { sb: Storyboard; device: VideoDevice; playing: boolean; loop?: boolean; sound?: boolean; onEnd?: () => void; className?: string }>(
  function VideoCanvas({ sb, device, playing, loop = false, sound = false, onEnd, className = "" }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const tRef = useRef(0.6);
    const endRef = useRef(onEnd); endRef.current = onEnd;
    useImperativeHandle(ref, () => ({ get canvas() { return canvasRef.current; } }), []);
    const d = DEVICES[device];
    const sized = { ...sb, device };
    useEffect(() => { tRef.current = 0.6; }, [sb]);
    useEffect(() => {
      const c = canvasRef.current; const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      c.width = d.w; c.height = d.h;
      const eng = videoEngine(); const T = eng.total(sized);
      if (tRef.current >= T) tRef.current = 0;
      eng.draw(ctx, sized, tRef.current, d.w, d.h);
      if (!playing) return;
      let raf = 0; let ac: AudioContext | null = null; let stopM = () => {}; let stopV = () => {};
      const from = tRef.current;
      if (sound) {
        try { ac = new AudioContext(); void ac.resume(); stopM = eng.music(ac, ac.destination, sized, ac.currentTime - from); } catch { /* sin audio */ }
        stopV = eng.speak(sized, from);
      }
      const start = performance.now() - from * 1000;
      const tick = () => {
        let t = (performance.now() - start) / 1000;
        if (t >= T) {
          if (loop && !sound) { t = 0; tRef.current = 0; eng.draw(ctx, sized, 0, d.w, d.h); raf = requestAnimationFrame(() => { const s2 = performance.now(); const inner = () => { const tt = ((performance.now() - s2) / 1000) % T; tRef.current = tt; eng.draw(ctx, sized, tt, d.w, d.h); raf = requestAnimationFrame(inner); }; inner(); }); return; }
          tRef.current = T; eng.draw(ctx, sized, T, d.w, d.h); endRef.current?.(); return;
        }
        tRef.current = t; eng.draw(ctx, sized, t, d.w, d.h); raf = requestAnimationFrame(tick);
      };
      tick();
      return () => { cancelAnimationFrame(raf); stopM(); stopV(); if (ac) void ac.close(); };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sb, device, playing, sound, loop]);
    return <canvas ref={canvasRef} className={`depof-video-canvas block h-auto max-h-full w-auto max-w-full rounded-lg shadow-xl ${className}`} style={{ aspectRatio: `${d.w}/${d.h}` }} />;
  },
);
