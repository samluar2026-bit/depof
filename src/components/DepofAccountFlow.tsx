import { useEffect, useState } from "react";
import { ArrowLeft, Check, LoaderCircle, Plus, ShieldCheck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DepofLogo } from "@/components/DepofLogo";
import { DEPOF_ACCOUNTS_FN, type DepofSession } from "@/lib/user";

const MINT = "text-[oklch(0.88_0.12_165)]";
const clean = (n: string) => n.normalize("NFC").trim().replace(/\s+/g, " ");

type Account = { email: string; displayName: string; hasCode: boolean; createdAt: string; original: boolean };
type Step = "name" | "choose" | "code" | "create";

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(DEPOF_ACCOUNTS_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "No se pudo completar la verificación.");
  return data as T;
}

/** Busca el nombre tal como está guardado en Depof (cuentas que existían antes de los correos @depof.bit). */
async function findLegacyName(name: string): Promise<string | null> {
  const key = name.toLocaleLowerCase();
  const [owned, member, profile] = await Promise.all([
    supabase.from("spaces").select("owner_name").ilike("owner_name", name).limit(1),
    supabase.from("members").select("user_name").ilike("user_name", name).limit(1),
    (supabase as any).from("depof_user_profiles").select("user_name").eq("user_key", key).limit(1),
  ]);
  return owned.data?.[0]?.owner_name ?? member.data?.[0]?.user_name ?? profile.data?.[0]?.user_name ?? null;
}

const fmtDate = (iso: string) => {
  try { return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; }
};

/**
 * Entrar o regresar a una cuenta de Depof.
 * - mode "enter": nombre nuevo → crea la cuenta con código; nombre repetido → elige tu cuenta o crea otra.
 * - mode "return": nombre → elige cuál de las cuentas con ese nombre es la tuya → código de 2 pasos.
 */
export function DepofAccountFlow({ mode, initialName = "", onBack, onEnter }: {
  mode: "enter" | "return"; initialName?: string; onBack: () => void; onEnter: (session: DepofSession) => void;
}) {
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState(initialName);
  const [legacyName, setLegacyName] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [picked, setPicked] = useState<Account | null>(null);
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cleanName = clean(name);
  const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  const pick = (account: Account) => { setPicked(account); setCode(""); setConfirm(""); setError(""); setStep("code"); };
  const startCreate = () => { setPicked(null); setCode(""); setConfirm(""); setError(""); setStep("create"); };

  const lookup = async (value: string) => {
    const n = clean(value);
    if (!n) { setError("Escribe el nombre de tu cuenta."); return; }
    setBusy(true); setError("");
    try {
      const legacy = await findLegacyName(n);
      setLegacyName(legacy);
      const { accounts: found } = await call<{ accounts: Account[] }>({ action: "list", name: n, legacyName: legacy ?? undefined });
      setAccounts(found);
      if (mode === "enter") {
        if (found.length === 0) startCreate(); else setStep("choose");
      } else if (found.length === 0) {
        setError("No encontramos una cuenta con ese nombre.");
      } else if (found.length === 1) {
        pick(found[0]);
      } else {
        setStep("choose");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo buscar la cuenta.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { if (mode === "enter" && initialName) void lookup(initialName); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submitCode = async () => {
    if (code.length !== 6) { setError("El código debe tener 6 números."); return; }
    const needsNewCode = step === "create" || (picked && !picked.hasCode);
    if (needsNewCode && code !== confirm) { setError("Los códigos no coinciden."); return; }
    setBusy(true); setError("");
    try {
      const session = step === "create"
        ? await call<DepofSession>({ action: "create", name: cleanName, code, legacyName: legacyName ?? undefined })
        : await call<DepofSession>({ action: picked!.hasCode ? "verify" : "setup", email: picked!.email, code });
      onEnter(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la verificación.");
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => {
    setError("");
    if (step === "name" || (mode === "enter" && step === "choose")) return onBack();
    if ((step === "code" || step === "create") && accounts.length > (mode === "return" ? 1 : 0)) return setStep("choose");
    if (mode === "enter") return onBack();
    setStep("name");
  };

  const codeInput = (value: string, set: (v: string) => void, label: string) => (
    <input aria-label={label} value={value} onChange={(e) => { set(onlyDigits(e.target.value)); setError(""); }}
      inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" maxLength={6}
      className="mt-3 w-full rounded-md border bg-input px-3 py-3 text-center font-mono text-2xl tracking-[0.5em] text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
  );

  const title = mode === "enter" ? "Entrar a Depof" : "Regresar a una cuenta";
  const newCode = step === "create" || (step === "code" && picked && !picked.hasCode);

  return (
    <form className="w-full max-w-sm rounded-xl border bg-card p-8 animate-in fade-in-0 zoom-in-95 duration-300"
      onSubmit={(e) => { e.preventDefault(); if (step === "name") void lookup(name); else if (step !== "choose") void submitCode(); }}>
      <button type="button" onClick={goBack} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Volver
      </button>
      <h1 className="text-4xl font-bold text-primary"><DepofLogo /></h1>
      <p className={`mt-2 text-sm font-semibold ${MINT}`}>{title}</p>

      {step === "name" && <>
        <p className="mt-1 text-sm text-muted-foreground">Paso 1 de 2 · Escribe el nombre de tu cuenta.</p>
        <input aria-label="Nombre de la cuenta" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="Tu nombre"
          className="mt-6 w-full rounded-md border bg-input px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
      </>}

      {step === "choose" && <>
        <p className="mt-1 text-sm text-muted-foreground">
          {accounts.length === 1 ? "Ya hay una cuenta" : `Hay ${accounts.length} cuentas`} llamada{accounts.length === 1 ? "" : "s"} <b className="text-foreground">{cleanName}</b>. Elige la tuya por su correo de Depof.
        </p>
        <ul className="mt-4 space-y-2">
          {accounts.map((a) => (
            <li key={a.email}>
              <button type="button" onClick={() => pick(a)}
                className="flex w-full items-center gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:border-primary/60 hover:bg-primary/5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent"><UserRound className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.displayName}</span>
                  <span className={`block truncate font-mono text-xs ${MINT}`}>{a.email}</span>
                  <span className="block text-xs text-muted-foreground">{a.original ? "Cuenta original · " : ""}Creada el {fmtDate(a.createdAt)}{a.hasCode ? "" : " · sin código aún"}</span>
                </span>
                <Check className="size-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
        {mode === "enter" && (
          <button type="button" onClick={startCreate}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm font-semibold text-muted-foreground hover:border-primary/60 hover:text-foreground">
            <Plus className="size-4" /> Ninguna es mía: crear otra cuenta «{cleanName}»
          </button>
        )}
      </>}

      {step === "code" && picked && <>
        <p className="mt-1 text-sm text-muted-foreground">
          Paso 2 de 2 · {picked.hasCode ? "Escribe tu código de verificación de 6 números para" : "Esta cuenta aún no tiene verificación en 2 pasos. Crea un código de 6 números para"}
        </p>
        <p className={`mt-1 break-all font-mono text-sm ${MINT}`}>{picked.email}</p>
        {codeInput(code, setCode, picked.hasCode ? "Código de verificación" : "Nuevo código")}
        {!picked.hasCode && codeInput(confirm, setConfirm, "Repite el código")}
      </>}

      {step === "create" && <>
        <p className="mt-1 text-sm text-muted-foreground">
          Paso 2 de 2 · Crea un código de 6 números para tu cuenta <b className="text-foreground">{cleanName}</b>. Te lo pediremos al regresar.
          {accounts.length > 0 && " Depof te dará un correo @depof.bit distinto para que tu cuenta no se mezcle con las otras."}
        </p>
        {codeInput(code, setCode, "Nuevo código")}
        {codeInput(confirm, setConfirm, "Repite el código")}
      </>}

      {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}
      {busy && step === "choose" && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Buscando cuentas…</p>}
      {step !== "choose" && (
        <button disabled={busy || (step === "name" ? !cleanName : code.length !== 6 || (!!newCode && confirm.length !== 6))}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : step !== "name" && <ShieldCheck className="size-4" />}
          {step === "name" ? "Continuar" : newCode ? "Guardar código y entrar" : "Verificar y entrar"}
        </button>
      )}
      <p className="mt-4 flex items-center justify-center gap-1 text-center text-xs text-muted-foreground">
        <ShieldCheck className={`size-3.5 ${MINT}`} /> El correo @depof.bit lo da Depof; no es un correo real.
      </p>
    </form>
  );
}
