// Pantalla de depof.auth (correo y contraseña o Google) para «Publicar con servidor → Node.js».
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { signIn, signUp, type DepofAuthUser } from "@/lib/depofAuth";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function DepofAuthScreen({ title, spaceId, onDone, onGoogle, initialError = "" }: { title: string; spaceId: string; onDone: (u: DepofAuthUser) => void; onGoogle: () => void; initialError?: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { onDone(mode === "in" ? await signIn(spaceId, email, password) : await signUp(spaceId, email, password, name)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary";
  return (
    <main className="grid flex-1 place-items-center overflow-auto bg-muted/40 p-4">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm space-y-3 rounded-lg border bg-background p-6 shadow-lg">
        <div className="text-center">
          <ShieldCheck className="mx-auto mb-2 size-10 text-primary" />
          <h1 className="font-mono text-lg font-bold">{title}</h1>
          <p className="text-sm text-muted-foreground">{mode === "in" ? "Inicia sesión para entrar" : "Crea tu cuenta para entrar"}</p>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 text-sm">
          <button type="button" onClick={() => { setMode("in"); setError(""); }} className={`rounded px-2 py-1.5 font-medium ${mode === "in" ? "bg-background shadow" : "text-muted-foreground"}`}>Iniciar sesión</button>
          <button type="button" onClick={() => { setMode("up"); setError(""); }} className={`rounded px-2 py-1.5 font-medium ${mode === "up" ? "bg-background shadow" : "text-muted-foreground"}`}>Crear cuenta</button>
        </div>
        <button type="button" onClick={onGoogle} disabled={busy} className="flex w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 py-2 text-sm font-medium text-[#3c4043] shadow-sm transition-colors hover:bg-[#f8f9fa] disabled:opacity-60">
          <GoogleIcon />Continuar con Google
        </button>
        <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />o con tu correo<span className="h-px flex-1 bg-border" /></div>
        {mode === "up" && <input className={field} placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" />}
        <input className={field} type="email" required placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <input className={field} type="password" required minLength={6} maxLength={72} placeholder="Contraseña (mínimo 6)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">{busy ? "Un momento…" : mode === "in" ? "Entrar" : "Crear cuenta"}</button>
        <p className="text-center text-[11px] text-muted-foreground">Protegido con depof.auth</p>
      </form>
    </main>
  );
}
