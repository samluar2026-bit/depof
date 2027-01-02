import type { Database } from "@/integrations/supabase/types";

// Additional contracts used by Depof's own backend. Keep generated Cloud types intact.
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: []; ComputedFields: never };
type Schema = Database["public"];
type Spaces = Schema["Tables"]["spaces"];
export type DepofDatabase = Omit<Database, "public"> & {
  public: Omit<Schema, "Tables" | "Functions"> & {
    Tables: Omit<Schema["Tables"], "spaces"> & {
      spaces: Omit<Spaces, "Row" | "Insert" | "Update"> & {
        Row: Spaces["Row"] & { web_version: number; web_version_initialized: boolean };
        Insert: Spaces["Insert"] & { web_version?: number; web_version_initialized?: boolean };
        Update: Spaces["Update"] & { web_version?: number; web_version_initialized?: boolean };
      };
      depof_user_profiles: Table<{ user_key: string; user_name: string; icon: string; updated_at: string }>;
      collab_messages: Table<{ id: string; space_id: string; sender_name: string; recipient_name: string; body: string; created_at: string }>;
      depof_auth_settings: Table<{ space_id: string; enabled: boolean; auth_provider: string }>;
      depof_identities: Table<{ user_id: string; depof_name: string; name_key: string; provider: string }>;
    };
    Functions: Schema["Functions"] & {
      depof_list_account_access_requests: { Args: Record<string, never>; Returns: { request_id: string; requester_name: string; created_at: string }[] };
      depof_list_accepted_account_access: { Args: Record<string, never>; Returns: { request_id: string; requester_name: string; space_ids: string[] }[] };
      depof_request_account_access: { Args: { p_owner_name: string }; Returns: string };
      depof_decide_account_access: { Args: { p_request_id: string; p_accept: boolean; p_space_ids?: string[] }; Returns: undefined };
      depof_revoke_account_access: { Args: { p_request_id: string }; Returns: undefined };
      depof_auth_set_enabled: { Args: { p_space_id: string; p_enabled: boolean }; Returns: boolean };
      depof_auth_set_provider: { Args: { p_space_id: string; p_provider: string }; Returns: string };
    };
  };
};