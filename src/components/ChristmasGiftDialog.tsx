import { useEffect, useRef, useState } from "react";
import { Music2, VolumeX, X } from "lucide-react";

type Props = { onClose: () => void };

export function ChristmasGiftDialog({ onClose }: Props) {
  const [musicOn, setMusicOn] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopMusic = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (audioRef.current) {
      void audioRef.current.close();
      audioRef.current = null;
    }
    setMusicOn(false);
  };

  const startMusic = async () => {
    if (musicOn) { stopMusic(); return; }
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    audioRef.current = ctx;
    await ctx.resume();
    const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 783.99, 587.33, 523.25, 587.33, 659.25, 523.25];
    let step = 0;
    const play = () => {
      const now = ctx.currentTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = notes[step % notes.length];
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.3);
      step++;
    };
    play();
    timerRef.current = window.setInterval(play, 330);
    setMusicOn(true);
  };

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    if (audioRef.current) void audioRef.current.close();
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="christmas-gift-title">
      <div className="christmas-gift-card relative my-auto w-full max-w-2xl overflow-hidden rounded-[28px] border border-white/25 bg-gradient-to-b from-[#102b55] via-[#173e70] to-[#102344] p-4 text-center text-white shadow-2xl sm:p-7">
        <button type="button" onClick={onClose} aria-label="Cerrar regalo" className="absolute right-3 top-3 z-20 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"><X className="size-5" /></button>
        <div className="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true">
          <span className="christmas-star christmas-star-a">✦</span><span className="christmas-star christmas-star-b">✧</span><span className="christmas-star christmas-star-c">✦</span>
          <span className="christmas-firework christmas-firework-a" /><span className="christmas-firework christmas-firework-b" /><span className="christmas-firework christmas-firework-c" />
        </div>
        <div className="relative mx-auto mb-2 w-full max-w-[330px]">
          <svg viewBox="0 0 340 230" role="img" aria-label="Santa Claus cansado con un gran saco lleno de regalos" className="mx-auto w-full drop-shadow-xl">
            <ellipse cx="170" cy="211" rx="110" ry="12" fill="#07182e" opacity=".45"/>
            <path d="M204 103c34-28 75-17 92 12 13 23 2 56-23 67-24 11-62-3-78-27z" fill="#a51f35" stroke="#f4c56b" strokeWidth="4"/>
            <path d="M235 103l23-16 13 18-24 16z" fill="#27a96b"/><path d="M267 129l23-8 7 21-25 8z" fill="#f2c84b"/>
            <path d="M130 110c-6 35-5 71 9 92h70c12-24 13-56 1-91z" fill="#c9273d" stroke="#f6d7d0" strokeWidth="5"/>
            <path d="M141 184h26l-2 25h-34c-5-9-1-19 10-25zm53 0h25l13 24h-37z" fill="#202b42"/>
            <path d="M133 202h34v9h-43c-4-4 1-9 9-9zm58 0h39c9 0 12 7 7 10h-39z" fill="#171d2d"/>
            <path d="M142 119l-17 35 19 9 17-34m34-10 18 36-19 9-17-34" fill="#f3c5b6" stroke="#f6d7d0" strokeWidth="4"/>
            <path d="M145 126l-17 28m73-28 17 28" stroke="#fff" strokeWidth="7" strokeLinecap="round"/>
            <path d="M122 90c0-36 23-62 56-62s58 25 58 62v29c0 35-25 58-58 58s-56-23-56-58z" fill="#f0c6a6" stroke="#e7b18e" strokeWidth="3"/>
            <path d="M119 96c-14-25-7-57 13-72 21-16 58-16 83 0 22 14 29 41 20 68-14-13-24-29-28-44-17 18-48 29-88 27z" fill="#c9273d" stroke="#f7d9d9" strokeWidth="5"/>
            <path d="M119 91c31 8 81 7 116-4l-4 16c-32 14-80 15-112 0z" fill="#fff4e9" stroke="#e7d7cb" strokeWidth="3"/>
            <circle cx="231" cy="22" r="13" fill="#fff" stroke="#e7d7cb" strokeWidth="3"/>
            <path d="M133 119c8-8 19-9 27-3m30 0c8-6 18-5 26 3" fill="none" stroke="#754638" strokeWidth="5" strokeLinecap="round"/>
            <path d="M142 132c6 5 13 5 19 0m30 0c6 5 13 5 19 0" fill="none" stroke="#493b37" strokeWidth="3" strokeLinecap="round"/>
            <path d="M166 143c6-7 13-7 20 0l-8 9z" fill="#d98273"/>
            <path d="M140 158c10-18 25-24 37-19 13-5 29 1 39 19-6 22-22 32-38 32s-32-10-38-32z" fill="#fff" stroke="#e6ddd5" strokeWidth="3"/>
            <path d="M155 160c12 7 30 7 44 0" stroke="#c9c0b7" strokeWidth="3" fill="none" strokeLinecap="round"/>
            <path d="M92 112c-18-2-29 13-23 27 5 12 20 13 33 6m148-24c19-3 30 11 25 25-5 12-19 15-32 8" fill="#f0c6a6" stroke="#e7b18e" strokeWidth="4"/>
            <path d="M74 137l-8 9m181-7 9 8" stroke="#fff" strokeWidth="7" strokeLinecap="round"/>
            <path d="M78 88l10-17 12 17-12 16z" fill="#f5c542"/><path d="M252 77l9-16 13 16-13 14z" fill="#28b779"/>
            <path d="M90 181l-10-10 12-12 12 12z" fill="#36b7e8"/><path d="M260 179l-10-10 12-12 12 12z" fill="#ef5274"/>
          </svg>
        </div>
        <div className="relative">
          <div className="mx-auto mb-2 inline-flex rounded-full border border-yellow-200/40 bg-yellow-300/15 px-4 py-1 text-xs font-bold uppercase tracking-[.22em] text-yellow-200">Regalo de Navidad</div>
          <h2 id="christmas-gift-title" className="text-3xl font-black tracking-tight sm:text-4xl">¡Navidad!</h2>
          <p className="mx-auto mt-3 max-w-lg text-lg font-semibold leading-relaxed text-white sm:text-xl">te hemos regalado 70GB para que sigas trabajando</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-2xl" aria-hidden="true"><span>🎄</span><span>🎁</span><span>❄️</span><span>⭐</span><span>🦌</span><span>🔔</span></div>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => void startMusic()} className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/20">
              {musicOn ? <VolumeX className="size-4" /> : <Music2 className="size-4" />}{musicOn ? "Apagar música" : "Música navideña"}
            </button>
            <button type="button" onClick={() => { stopMusic(); onClose(); }} className="rounded-xl bg-gradient-to-r from-yellow-300 to-amber-400 px-7 py-2.5 font-black text-[#38220a] shadow-lg transition-transform hover:scale-[1.03]">Gracias!!</button>
          </div>
          <p className="mt-3 text-[11px] text-white/60">La música es una melodía original de Depof.</p>
        </div>
      </div>
    </div>
  );
}
