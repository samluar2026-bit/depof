import type { ProFile, ProMember } from "@/lib/depofMeta";

export type ProContext = {
  spaceId: string;
  spaceName: string;
  ownerName: string;
  userName: string;
  canEdit: boolean;
  isOwner: boolean;
  domain: string | null;
  files: ProFile[];
  members: ProMember[];
  offline: boolean;
  pendingOffline: number;
  reload: () => Promise<void>;
  openInspector: () => void;
  saveOfflineCopy: () => Promise<void>;
  stageChanges: (operations: { action: "create" | "update"; path: string; content: string; is_folder?: boolean }[]) => void;
};

export function teamNames(ctx: ProContext) {
  return [ctx.ownerName, ...ctx.members.filter((m) => m.status === "approved" && m.user_name !== ctx.ownerName).map((m) => m.user_name)];
}
