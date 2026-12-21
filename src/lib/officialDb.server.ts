// Cliente de servidor para la base de datos OFICIAL de Depof (Lovable Cloud del proyecto).
// Aquí viven las tablas reales: spaces, files, members y space_proxies.
// Usa solo SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY del entorno de Lovable Cloud;
// ignora a propósito DEPOF_SUPABASE_URL / DEPOF_SERVICE_ROLE_KEY, que apuntan a la base secundaria.
// SOLO servidor: no importar desde código que llegue al navegador.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const SECONDARY_DB_REF = "gcvxwimitqytrracyjlt";

function createOfficialClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY de la base oficial de Depof.");
  }
  if (url.includes(SECONDARY_DB_REF)) {
    throw new Error("SUPABASE_URL apunta a la base secundaria; el proxy solo usa la base oficial de Depof.");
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
