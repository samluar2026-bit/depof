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
  stageChanges: (operations: ({ action: "create" | "update"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string })[]) => void;
  /** Rama activa (null = main). Publicar en una rama no toca main. */
  branchName?: string | null;
  /** HTML de la vista previa de una página (mismo motor que la vista previa de Depof). */
  previewAt?: (path: string) => string;
  /** Quién está en el espacio ahora mismo (colaboración en vivo). */
  livePeers?: { key: string; name: string; path: string; color: string; typing: boolean; branch: string }[];
  liveConnected?: boolean;
};

export function teamNames(ctx: ProContext) {
  return [ctx.ownerName, ...ctx.members.filter((m) => m.status === "approved" && m.user_name !== ctx.ownerName).map((m) => m.user_name)];
}
