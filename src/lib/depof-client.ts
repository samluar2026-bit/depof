import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase as existingClient } from "@/integrations/supabase/client";
import type { DepofDatabase } from "./depof-database-types";

// Reuse the exact connection, session and fetch implementation; only augment its schema types.
export const supabase = existingClient as unknown as SupabaseClient<DepofDatabase>;