// Cliente de autenticación de Depof: vive en el Supabase independiente "Depof" (gcvx...).
// Ya no depende de Lovable Cloud.
import { createClient } from "@supabase/supabase-js";

export const DEPOF_AUTH_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
export const DEPOF_AUTH_PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

export const authClient = createClient(
  DEPOF_AUTH_URL,
  DEPOF_AUTH_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "depof-account-auth",
    },
  },
);
