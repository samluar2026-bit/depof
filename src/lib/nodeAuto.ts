// «Publicar con servidor → Node.js» para espacios sin package.json (HTML, React, Solid, Vue, AI SDK…):
// Depof compila la web igual que en «Publicar» y genera un servidor Node que la sirve y ejecuta api/*.
import { buildPreview, buildPreviewPage, normalizeHtmlFiles } from "./preview";
import { nodeAutoProject } from "./depofServerApi";

type AnyFile = { path: string; content: string | null; is_folder?: boolean | null };

export function autoNodeFiles(files: AnyFile[], spaceId: string) {
  const list = normalizeHtmlFiles(files.filter((file) => !file.is_folder).map((file) => ({ path: file.path, content: file.content ?? "" })));
  const pages: Record<string, string> = {};
  for (const file of list) {
    if (!/\.html$/i.test(file.path) || /(^|\/)node_modules\//.test(file.path)) continue;
    pages[file.path] = buildPreviewPage(list, file.path, { spaceId });
  }
  if (!pages["index.html"]) {
    const entry = list.find((file) => /(^|\/)(main|index|App)\.(tsx|jsx|ts|js|py|rb|md|vue|svelte)$/i.test(file.path)) ?? list[0];
    pages["index.html"] = buildPreview(list, entry, { spaceId });
  }
  return nodeAutoProject(list, pages);
}
