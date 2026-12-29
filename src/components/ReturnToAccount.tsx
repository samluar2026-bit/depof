import { useState } from "react";
import { ArrowLeft, LoaderCircle, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DepofLogo } from "@/components/DepofLogo";

const TWO_STEP_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-two-step";
const MINT = "text-[oklch(0.88_0.12_165)]";

type Step = "name" | "verify" | "setup";

async function twoStep(action: "status" | "setup" | "verify", name: string, code?: string) {
  const res = await fetch(TWO_STEP_FN, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, name, code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "No se pudo completar la verificación.");
  return data as { hasCode?: boolean; ok?: boolean };
}

async function accountExists(name: string) {
  const key = name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const [owned, member, profile] = await Promise.all([
    supabase.from("spaces").select("id").ilike("owner_name", name).limit(1),
    supabase.from("members").select("space_id").ilike("user_name", name).limit(1),
    (supabase as any).from("depof_user_profiles").select("user_key").eq("user_key", key).limit(1),
  ]);
  return (owned.data?.length ?? 0) > 0 || (member.data?.length ?? 0) > 0 || (profile.data?.length ?? 0) > 0;
}

/** «Regresar a una cuenta»: nombre + verificación en 2 pasos con código de 6 números. */
export function ReturnToAccount({ onBack, onEnter }: { onBack: () => void; onEnter: (name: string) => void }) {
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const cleanName = name.normalize("NFC").trim().replace(/\s+/g, " ");
  const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      if (step === "name") {
        if (!cleanName) { setError("Escribe el nombre de tu cuenta."); return; }
        if (!(await accountExists(cleanName))) { setError("No encontramos una cuenta con ese nombre."); return; }
        const { hasCode } = await twoStep("status", cleanName);
        setCode(""); setConfirm("");
        setStep(hasCode ? "verify" : "setup");
        return;
      }
      if (code.length !== 6) { setError("El código debe tener 6 números."); return; }
      if (step === "setup") {
        if (code !== confirm) { setError("Los códigos no coinciden."); return; }
        await twoStep("setup", cleanName, code);
      } else {
        await twoStep("verify", cleanName, code);
      }
      onEnter(cleanName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la verificación.");
    } finally {
      setBusy(false);
    }
  };

  const codeInput = (value: string, set: (v: string) => void, label: string) => (
    <input aria-label={label} value={value} onChange={(e) => { set(onlyDigits(e.target.value)); setError(""); }}
      inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" maxLength={6}
      className="mt-3 w-full rounded-md border bg-input px-3 py-3 text-center font-mono text-2xl tracking-[0.5em] text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
  );

  return (
    <form className="w-full max-w-sm rounded-xl border bg-card p-8 animate-in fade-in-0 zoom-in-95 duration-300"
      onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <button type="button" onClick={step === "name" ? onBack : () => { setStep("name"); setError(""); }}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {step === "name" ? "Volver" : "Cambiar nombre"}
      </button>
      <h1 className="text-4xl font-bold text-primary"><DepofLogo /></h1>
      <p className={`mt-2 text-sm font-semibold ${MINT}`}>Regresar a una cuenta</p>

      {step === "name" && <>
        <p className="mt-1 text-sm text-muted-foreground">Paso 1 de 2 · Escribe el nombre de tu cuenta.</p>
        <input aria-label="Nombre de la cuenta" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="Tu nombre"
          className="mt-6 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
      </>}

      {step === "verify" && <>
        <p className="mt-1 text-sm text-muted-foreground">Paso 2 de 2 · Escribe tu código de verificación de 6 números para <b className="text-foreground">{cleanName}</b>.</p>
        {codeInput(code, setCode, "Código de verificación")}
      </>}

      {step === "setup" && <>
        <p className="mt-1 text-sm text-muted-foreground">Paso 2 de 2 · <b className="text-foreground">{cleanName}</b> aún no tiene verificación en 2 pasos. Crea un código de 6 números; te lo pediremos la próxima vez.</p>
        {codeInput(code, setCode, "Nuevo código")}
        {codeInput(confirm, setConfirm, "Repite el código")}
      </>}

      {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}
      <button disabled={busy || (step === "name" ? !cleanName : code.length !== 6 || (step === "setup" && confirm.length !== 6))}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : step !== "name" && <ShieldCheck className="size-4" />}
        {step === "name" ? "Continuar" : step === "setup" ? "Guardar código y entrar" : "Verificar y entrar"}
      </button>
      <p className="mt-4 flex items-center justify-center gap-1 text-xs text-muted-foreground"><ShieldCheck className={`size-3.5 ${MINT}`} /> Verificación en 2 pasos de Depof</p>
    </form>
  );
}
