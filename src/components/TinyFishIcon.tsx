import { TINYFISH_LOGO } from "@/lib/tinyfish";

/** Icono oficial de TinyFish (tinyfish.ai). */
export function TinyFishIcon({ className = "size-4" }: { className?: string }) {
  return <img src={TINYFISH_LOGO} alt="" aria-hidden="true" className={`${className} shrink-0 object-contain`} draggable={false} />;
}
