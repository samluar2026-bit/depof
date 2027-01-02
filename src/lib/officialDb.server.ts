// Cliente de servidor para la base de datos de Depof donde viven spaces, files, members y space_proxies.
// La base oficial de Lovable Cloud dejó de responder (Cloudflare 530 / Origin DNS error), así que ahora
// usa la base INDEPENDIENTE: DEPOF_SUPABASE_URL + DEPOF_SERVICE_ROLE_KEY (la misma que usa el navegador).
// SOLO servidor: no importar desde código que llegue al navegador.
import { createClient } from "@supabase/supabase-js";
import type { DepofDatabase as Database } from "./depof-database-types";

const DEPOF_DB_REF = "gcvxwimitqytrracyjlt";

function createOfficialClient() {
  const url = process.env["DEPOF_SUPABASE_URL"] || `https://${DEPOF_DB_REF}.supabase.co`;
  const key = process.env["DEPOF_SERVICE_ROLE_KEY"];
  if (!key) {
    throw new Error("Falta DEPOF_SERVICE_ROLE_KEY de la base independiente de Depof.");
  }
  if (!url.includes(DEPOF_DB_REF)) {
    throw new Error("DEPOF_SUPABASE_URL no apunta a la base independiente de Depof.");
  }
  const isNewKey = key.startsWith("sb_secret_") || key.startsWith("sb_publishable_");
  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (isNewKey && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

let client: ReturnType<typeof createOfficialClient> | undefined;
export function getOfficialDb() {
  if (!client) client = createOfficialClient();
  return client;
}
