import { supabase } from "@/integrations/supabase/client";

export type CommitRenameEntry = {
  id: string;
  at: string;
  user?: string;
  action?: string;
  path?: string;
  detail?: string;
  aiAction?: string;
};

export type CommitRenameFile = { path: string; content: string; is_folder?: boolean };

const RENAMER_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-commit-namer";
const PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";
const SECRET_PATH = /(^|\/)(\.env(?:\.[^/]*)?|secrets?|credentials?|private|certs?|keys?|tokens?)(\/|\.|$)/i;
const SECRET_EXT = /\.(pem|key|p12|pfx|crt|cer|keystore|sqlite|db|zip|lock|log)$/i;

function safePath(path: string) {
  return !path.startsWith(".depof/") && !SECRET_PATH.test(path) && !SECRET_EXT.test(path);
}

function redact(content: string) {
  return content
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi, "[SECRETO OMITIDO]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [SECRETO OMITIDO]")
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{25,})\b/g, "[SECRETO OMITIDO]")
    .replace(/((?:api[_-]?key|secret|password|passwd|token|access[_-]?key)\s*[:=]\s*["']?)[^\s"'\x60,;]{8,}/gi, "$1[SECRETO OMITIDO]")
    .replace(/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\b/g, "[JWT OMITIDO]");
}

export async function getCommitRenamerStatus(): Promise<boolean> {
  try {
    const response = await fetch(RENAMER_URL, { headers: { apikey: PUBLISHABLE_KEY }, signal: AbortSignal.timeout(9000) });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.available === true;
  } catch {
    return false;
  }
}

export async function renameCommitBatch(
  spaceId: string,
  spaceName: string,
  entries: CommitRenameEntry[],
  sourceFiles: CommitRenameFile[],
): Promise<Map<string, string>> {
  const changedPaths = new Set(entries.map((entry) => entry.path).filter((path): path is string => !!path));
  const candidates = sourceFiles
    .filter((file) => !file.is_folder && typeof file.path === "string" && typeof file.content === "string" &&
      safePath(file.path) && !file.content.startsWith("data:") && file.content.length <= 6000)
    .map((file) => {
      const score = [...changedPaths].reduce((total, path) => total + (file.path === path ? 1000 : file.path.startsWith(path + "/") || path.startsWith(file.path + "/") ? 100 : 0), 0);
      return { file, score };
    })
    .sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path));

  const files: { path: string; content: string }[] = [];
  let total = 0;
  for (const { file } of candidates) {
    const content = redact(file.content).slice(0, 3000);
    if (!content.trim() || total + content.length > 100_000) continue;
    files.push({ path: file.path, content });
    total += content.length;
    if (files.length >= 80) break;
  }

  const response = await fetch(RENAMER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${PUBLISHABLE_KEY}` },
    body: JSON.stringify({
      spaceId,
      spaceName,
      isPublic: true,
      noRename: false,
      entries: entries.slice(0, 80).map(({ id, at, user, action, path, detail }) => ({ id, at, user, action, path, detail })),
      files,
    }),
    signal: AbortSignal.timeout(50000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data?.renames)) {
    const error = new Error(typeof data?.error === "string" ? data.error : `Error de renombrado (HTTP ${response.status}).`);
    (error as Error & { code?: string }).code = typeof data?.code === "string" ? data.code : "RENAMER_ERROR";
    throw error;
  }
  const allowed = new Set(entries.map((entry) => entry.id));
  const result = new Map<string, string>();
  for (const item of data.renames) {
    if (!item || typeof item.id !== "string" || !allowed.has(item.id) || typeof item.title !== "string") continue;
    const title = item.title.replace(/[\r\n]+/g, " ").trim().slice(0, 100);
    if (title.length >= 3) result.set(item.id, title);
  }
  return result;
}
