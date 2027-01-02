// «Quitar confirmaciones de tus espacios»: cuando está activado, los cambios que publicas en TUS
// espacios se autorizan solos (sin pasar por «Cambios» ni pedir confirmación). Se guarda por
// cuenta en este navegador. Los cambios de colaboradores siguen llegando a «Cambios».
import { useEffect, useState } from "react";

const EVENT = "depof:auto-approve";
const norm = (n: string) => n.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
const key = (name: string) => `depof:auto-approve:${norm(name)}`;

export function isAutoApproveOn(name: string | null | undefined): boolean {
  if (!name || typeof window === "undefined") return false;
  try { return window.localStorage.getItem(key(name)) === "1"; } catch { return false; }
}

export function setAutoApprove(name: string, on: boolean) {
  try {
    if (on) window.localStorage.setItem(key(name), "1"); else window.localStorage.removeItem(key(name));
  } catch { /* almacenamiento bloqueado */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function sameName(a: string | null | undefined, b: string | null | undefined) {
  return !!a && !!b && norm(a) === norm(b);
}

export function useAutoApprove(name: string | null | undefined) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(isAutoApproveOn(name));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, [name]);
  return [on, (next: boolean) => { if (name) setAutoApprove(name, next); }] as const;
}
