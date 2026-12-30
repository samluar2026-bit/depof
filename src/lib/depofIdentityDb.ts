// Identidad de Depof en la base de datos INDEPENDIENTE de Depof (no la oficial).
// La función depof-identity verifica el token del login real (Google, Supabase Auth oficial)
// y guarda el nombre en public.depof_identities, una tabla con RLS cerrada al público.
export const DEPOF_IDENTITY_FN = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-identity";

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch(DEPOF_IDENTITY_FN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(data?.error || "No se pudo conectar con las cuentas de Depof.");
  return data;
}

/** Nombre de Depof de la cuenta con sesión. La primera vez lo crea (conserva el nombre de este navegador si está libre). */
export const identityMe = (accessToken: string, preferred?: string) =>
  call<{ name: string }>({ action: "me", accessToken, preferred });

/** Cambia el nombre de la cuenta con sesión, si ninguna otra cuenta lo tiene. */
export const identityRename = (accessToken: string, name: string) =>
  call<{ name: string }>({ action: "rename", accessToken, name });

/** Para la entrada de bots/IA: true si ese nombre pertenece a una cuenta real. */
export const identityClaimed = (name: string) =>
  call<{ claimed: boolean }>({ action: "claimed", name });
