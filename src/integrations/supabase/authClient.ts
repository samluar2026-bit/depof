// Cliente de autenticación del proyecto Depof (Lovable Cloud).
// La base independiente gcvx... se reserva para espacios, archivos y miembros.
import { createClient } from "@supabase/supabase-js";

export const DEPOF_AUTH_URL = "https://c--afdc45a6-7300-4b4e-8003-17af3331f7d3-prod.lovable.cloud";
export const DEPOF_AUTH_PUBLISHABLE_KEY = "sb_publishable_5oUm4kow-0LZM92HJguiuw_5zBBpwHh";

export const authClient = createClient(
  DEPOF_AUTH_URL,
  DEPOF_AUTH_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
