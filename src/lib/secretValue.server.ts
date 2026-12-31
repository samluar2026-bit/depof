// SOLO servidor: los valores de space_secrets se guardan cifrados ("depofenc:v1:…", migración
// 20261230223000_encrypt_depof_stored_secrets_v1.sql). Esto devuelve el valor real para usarlo en el servidor.
// Si el valor todavía no está cifrado (base sin esa migración), lo devuelve tal cual.
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

export async function plainSecret(db: unknown, value: string | null | undefined): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (!value.startsWith("depofenc:v1:")) return value;
  const { data, error } = await (db as RpcClient).rpc("depof_decrypt_secret", { p_value: value });
  if (error || typeof data !== "string") throw new Error("No se pudo descifrar un secreto del espacio.");
  return data;
}
