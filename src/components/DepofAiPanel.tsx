import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useUserName } from "@/lib/user";
import { useDepofPlan } from "@/lib/depofPlan";
import { TokenPicker, useAgentTokens } from "@/components/plans/TokenPicker";
import { GeneratedImageCard } from "@/components/ai/GeneratedImageCard";
import { TypingPlaceholder } from "@/components/ai/TypingPlaceholder";
import { generateAiImage, imageDataUrl, imageFileName, type AiImage } from "@/lib/depofImages";

type WorkspaceFile = { path: string; content: string; is_folder?: boolean };
type FileChange = { action: "update" | "create"; path: string; content: string } | { action: "delete"; path: string };
type PublishProposal = { domain: string };
type DepofAiPanelProps = {
  spaceId: string;
  spaceName: string;
  files: WorkspaceFile[];
  activeFilePath: string;
  open: boolean;
  onClose: () => void;
  onApplyChanges: (changes: FileChange[]) => Promise<void>;
  onRequestPublish: (domain: string) => void;
};

type ChatMessage = { role: "user" | "assistant"; content: string; image?: AiImage | undefined };
type ImageProposal = { prompt: string; name: string; caption: string };
const TYPING_IDEAS = [
  "Genérame una imagen de mi perfil…",
  "Lista mis archivos y resúmelos…",
  "Cambia los colores de mi web a azul…",
  "Genérame un fondo para mi portada…",
  "Añade una sección de contacto…",
  "Genérame un logo para mi app de perros…",
  "Revisa por qué no funciona mi botón…",
];

const DEPOF_AI_URL = "https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

async function readFunctionError(response: Response) {
  try {
    const payload = await response.json();
    if (typeof payload?.error === "string" && payload.error.trim()) return payload.error;
  } catch {
    // The server may return a non-JSON response.
  }
  return `No se pudo conectar con Depof AI (HTTP ${response.status}). Inténtalo de nuevo.`;
}

function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\x60[^`]+\x60|\[[^\]]+\]\([^)]+\))/g;
  return text.split(pattern).filter(Boolean).map((part, index) => {
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{link[1]}</a>;
    return part;
  });
}

function MarkdownResponse({ content }: { content: string }) {
  const normalized = content
    .replace(/^\s*\+\*\*!###\s*/m, "")
    .replace(/^\s*\+\s+(?=\S)/gm, "")
    .trim();
  const lines = normalized.split("\n");
  const lineAt = (lineIndex: number) => lines[lineIndex] ?? "";
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lineAt(index);
    if (!line.trim()) { index++; continue; }

    if (line.trim().startsWith("```")) {
      const language = line.trim().slice(3).trim();
      index++;
      const code: string[] = [];
      while (index < lines.length && !lineAt(index).trim().startsWith("```")) code.push(lineAt(index++));
      if (index < lines.length) index++;
      const codeText = code.join("\n");
      const isHtmlExample = /^(html|htm|xhtml)$/i.test(language) ||
        /<!doctype\s+html|<html[\s>]|<\/?(div|section|header|main|footer|button|p|h[1-6]|a|img|form|input|table|ul|ol|li|nav|article|span|style|script)(\s|\/?>)/i.test(codeText);
      if (isHtmlExample) {
        const htmlLines = codeText.split("\n").filter((entry) => entry.trim());
        blocks.push(
          <div key={blocks.length} className="my-3 overflow-hidden rounded-xl border border-border/70 bg-muted/60">
            <div className="border-b border-border/70 px-3 py-2 text-xs font-semibold">Ejemplo HTML</div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead className="bg-muted"><tr><th className="w-12 border-b border-border/70 px-3 py-2">N.º</th><th className="border-b border-border/70 px-3 py-2">Código HTML</th></tr></thead>
                <tbody>{htmlLines.map((entry, lineIndex) => <tr key={lineIndex} className="even:bg-background/40"><td className="border-b border-border/40 px-3 py-2 align-top text-muted-foreground">{lineIndex + 1}</td><td className="border-b border-border/40 px-3 py-2"><code className="whitespace-pre font-mono">{entry}</code></td></tr>)}</tbody>
              </table>
            </div>
          </div>,
        );
      } else {
        blocks.push(
          <div key={blocks.length} className="my-3 overflow-hidden rounded-xl border border-border/70 bg-muted/70">
            {language && <div className="border-b border-border/70 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{language}</div>}
            <pre className="overflow-x-auto p-3 text-xs leading-6 sm:text-sm"><code>{codeText}</code></pre>
          </div>,
        );
      }
      continue;
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1]?.length ?? 1;
      const classes = level <= 2 ? "text-base font-semibold" : "text-sm font-semibold";
      blocks.push(<h3 key={blocks.length} className={`mb-2 mt-4 ${classes}`}>{renderInline(heading[2] ?? "")}</h3>);
      index++;
      continue;
    }

    if (/^\s*([-*_])\1\1+\s*$/.test(line)) {
      blocks.push(<hr key={blocks.length} className="my-3 border-border" />);
      index++;
      continue;
    }

    if (line.includes("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lineAt(index + 1))) {
      const cells = (value: string) => value.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map((cell) => cell.trim());
      const headers = cells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lineAt(index).includes("|") && lineAt(index).trim()) rows.push(cells(lineAt(index++)));
      blocks.push(
        <div key={blocks.length} className="my-3 overflow-x-auto rounded-xl border border-border/70 bg-muted/60">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-muted font-semibold"><tr>{headers.map((cell, cellIndex) => <th key={cellIndex} className="border-b border-border/70 px-3 py-2">{renderInline(cell)}</th>)}</tr></thead>
            <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className="even:bg-background/40">{headers.map((_, cellIndex) => <td key={cellIndex} className="border-b border-border/40 px-3 py-2 align-top">{renderInline(row[cellIndex] ?? "")}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lineAt(index))) quote.push(lineAt(index++).replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote key={blocks.length} className="my-3 border-l-2 border-primary/60 bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{quote.map((part, quoteIndex) => <p key={quoteIndex}>{renderInline(part)}</p>)}</blockquote>);
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lineAt(index))) items.push(lineAt(index++).replace(/^\s*[-*+]\s+/, ""));
      blocks.push(<ul key={blocks.length} className="my-2 list-disc space-y-1 pl-5 text-sm leading-6">{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</ul>);
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lineAt(index))) items.push(lineAt(index++).replace(/^\s*\d+[.)]\s+/, ""));
      blocks.push(<ol key={blocks.length} className="my-2 list-decimal space-y-1 pl-5 text-sm leading-6">{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}</ol>);
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && lineAt(index).trim() && !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\x60``)/.test(lineAt(index)) && !(lineAt(index).includes("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lineAt(index + 1)))) {
      paragraph.push(lineAt(index++).trim());
    }
    blocks.push(<p key={blocks.length} className="my-2 text-sm leading-6">{renderInline(paragraph.join(" "))}</p>);
  }

  return <div className="depof-ai-response break-words">{blocks}</div>;
}

function parseAgentResult(raw: string): { answer: string; changes: FileChange[]; publish: PublishProposal | null; image: ImageProposal | null } | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const value = JSON.parse(cleaned);
    if (!value || typeof value.answer !== "string" || !Array.isArray(value.changes)) return null;
    const changes: FileChange[] = [];
    for (const item of value.changes) {
      if (!item || !((item.action === "update" || item.action === "create") && typeof item.path === "string" && typeof item.content === "string" || item.action === "delete" && typeof item.path === "string" && item.content === undefined)) return null;
      changes.push(item.action === "delete" ? { action: "delete", path: item.path } : { action: item.action, path: item.path, content: item.content });
    }
    const publish = value.publish === null || value.publish === undefined ? null :
      typeof value.publish === "object" && typeof value.publish.domain === "string" && /^[a-z0-9-]{1,40}$/.test(value.publish.domain)
        ? { domain: value.publish.domain } : null;
    if (value.publish !== null && value.publish !== undefined && !publish) return null;
    const img = value.image;
    const image = img && typeof img === "object" && typeof img.prompt === "string" && img.prompt.trim()
      ? { prompt: img.prompt, name: typeof img.name === "string" ? img.name : "", caption: typeof img.caption === "string" ? img.caption : "" } : null;
    return { answer: value.answer, changes, publish, image };
  } catch {
    return null;
  }
}

export function DepofAiPanel({ spaceId, spaceName, files, activeFilePath, open, onClose, onApplyChanges, onRequestPublish }: DepofAiPanelProps) {
  const [message, setMessage] = useState("");
  const { name: userName } = useUserName();
  const { isPro } = useDepofPlan(userName);
  const agentTokens = useAgentTokens("agente", isPro, 5000);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<FileChange[]>([]);
  const [pendingPublish, setPendingPublish] = useState<PublishProposal | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const saveImage = async (image: AiImage) => {
    const path = `assets/${imageFileName(image.name)}`;
    const content = await imageDataUrl(image.url);
    await onApplyChanges([{ action: files.some((f) => f.path === path) ? "update" : "create", path, content }]);
    return `Enviada a Cambios como ${path} ✓`;
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = message.trim();
    if (!value || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: value }];
    setMessages(nextMessages);
    setMessage("");
    setError("");
    setPendingChanges([]);
    setPendingPublish(null);
    setLoading(true);

    try {
      const validFiles = files.filter((file) =>
        !file.is_folder && typeof file.path === "string" && file.path.trim() &&
        typeof file.content === "string"
      );
      const fileManifest = validFiles.map((file) => file.path).slice(0, 300);
      const conversationText = nextMessages.slice(-6).map((item) => item.content).join(" ").toLowerCase();
      const visualInterfaceTask = /(?:interfaz|apariencia|dise[nñ]o visual|tema|paleta|fondo|colores?|tipograf[ií]a|estilos?)/i.test(conversationText) &&
        /(?:cambia|cambiar|modifica|modificar|ajusta|ajustar|pon|poner|coloca|aplica|haz|mejora|redise[nñ]a)/i.test(conversationText);
      const explicitCssTask = /\bcss\b|hoja(?:s)? de estilos/i.test(conversationText);
      const stopWords = new Set(["para", "con", "una", "uno", "por", "que", "del", "las", "los", "como", "quiero", "necesito", "haz", "hacer", "añade", "agrega", "crear", "crea", "pon", "poner", "the", "and", "for", "with", "from"]);
      const terms = [...new Set((conversationText.match(/[a-záéíóúñ0-9_.-]{3,}/gi) ?? [])
        .map((term) => term.toLowerCase()).filter((term) => !stopWords.has(term)))];
      const explicitHtmlTask = /\b(html|htm|xhtml)\b/i.test(conversationText);
      const explicitPythonTask = /\b(python|py)\b/i.test(conversationText);
      const explicitPhpTask = /\bphp\b/i.test(conversationText);
      const markupTask = explicitHtmlTask || visualInterfaceTask || /(?:estructura|maquetaci[oó]n|p[aá]gina|secci[oó]n|formulario|men[uú]|encabezado|cabecera|footer|header|navbar|elementos|contenido|dise[nñ]o)/i.test(conversationText);
      const styleTask = explicitCssTask || /(?:estilos?|colores?|apariencia|tema|paleta|tipograf[ií]a|sombras?|bordes?)/i.test(conversationText);
      const behaviorTask = /(?:funcionalidad|funcionamiento|l[oó]gica|interacci[oó]n|evento|clic|click|bot[oó]n|animaci[oó]n|validaci[oó]n|estado|datos|guardar|cargar|api|error|bug|fall[oa]|corregir|arreglar)/i.test(conversationText);
      const backendTask = /(?:backend|servidor|server|api|endpoint|base de datos|database|consulta|query|autenticaci[oó]n|login|registro|supabase|funci[oó]n de servidor)/i.test(conversationText);
      const stateTask = /(?:estado|store|stores|zustand|redux|context|hook|hooks|datos globales)/i.test(conversationText);
      const testTask = /(?:pruebas?|tests?|specs?|vitest|jest|playwright|cypress|comprobar|verificar)/i.test(conversationText);
      const docsTask = /(?:documentaci[oó]n|readme|manual|instrucciones|explicar el proyecto)/i.test(conversationText);
      const assetTask = /(?:imagen|im[aá]genes|icono|iconos|logo|fuente|fuentes|font|svg|ilustraci[oó]n|recurso visual|asset)/i.test(conversationText);
      const configTask = /(?:configuraci[oó]n|dependencias|paquetes?|build|compilaci[oó]n|scripts? de npm|vite|typescript config|tsconfig|yaml|toml)/i.test(conversationText);
      const rankedFiles = validFiles.map((file, index) => {
        const path = file.path.toLowerCase().replace(/\\/g, "/");
        const basename = path.split("/").pop() ?? "";
        const extension = basename.match(/\.([a-z0-9]+)$/i)?.[1] ?? "";
        const sourceExtensions = ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts", "vue", "svelte", "astro", "php", "py"];
        const styleExtensions = ["css", "scss", "sass", "less"];
        const assetExtensions = ["png", "jpg", "jpeg", "webp", "gif", "ico", "svg", "avif", "woff", "woff2", "ttf", "otf"];
        let score = file.path === activeFilePath ? 10000 : 0;

        if (styleTask) {
          if (styleExtensions.includes(extension)) score += explicitCssTask ? 18000 : 8000;
          if (["tsx", "jsx", "vue", "svelte", "astro", "html", "htm", "php"].includes(extension)) score += 2500;
          if (visualInterfaceTask && !explicitCssTask && /(^|\/)index\.html?$/i.test(path)) score += 24000;
          if (/(^|\/)(styles?|themes?|tokens?|tailwind|postcss)(\/|\.|-|$)/i.test(path)) score += 1800;
        }
        if (markupTask) {
          if (explicitHtmlTask && ["html", "htm", "xhtml"].includes(extension)) score += 18000;
          else if (["tsx", "jsx", "vue", "svelte", "astro", "php"].includes(extension)) score += 12000;
          else if (["html", "htm", "xhtml"].includes(extension)) score += 10000;
          else if (["js", "ts", "mjs", "cjs", "mts", "cts"].includes(extension)) score += 2500;
          if (/(^|\/)(index|main|app)\.(html?|xhtml)$/i.test(path)) score += visualInterfaceTask && !explicitCssTask && /(^|\/)index\.html?$/i.test(path) ? 24000 : 2500;
          if (/(^|\/)(pages?|routes?)\//i.test(path)) score += 2200;
        }
        if (behaviorTask) {
          if (sourceExtensions.includes(extension)) score += 13000;
          if (["html", "htm", "css", "scss", "sass", "less"].includes(extension)) score += 1000;
          if (/\.(test|spec)\.[^.]+$/i.test(basename)) score += testTask ? 7000 : 500;
        }
        if (backendTask) {
          if (["js", "mjs", "cjs", "ts", "mts", "cts", "php", "py"].includes(extension)) score += 9000;
          if (/(^|\/)(api|server|servers|backend|functions?|supabase|edge-functions?)\//i.test(path)) score += 6500;
        }
        if (stateTask) {
          if (/(^|\/)(stores?|hooks?|context|contexts|state|states)\//i.test(path)) score += 7500;
          if (/(store|hook|context|state)/i.test(basename)) score += 3500;
          if (sourceExtensions.includes(extension)) score += 1500;
        }
        if (testTask && (/(^|\/)(__tests__|tests?|e2e)\//i.test(path) || /\.(test|spec)\.[^.]+$/i.test(basename))) score += 11000;
        if (docsTask && ["md", "mdx", "txt"].includes(extension)) score += 10000;
        if (assetTask && assetExtensions.includes(extension)) score += 12000;
        if (configTask) {
          if (/^(package\.json|[^/]*config\.[^/]+|tsconfig[^/]*\.json|vite\.config\.[^/]+|[^/]+\.(json|ya?ml|toml))$/.test(basename)) score += 15000;
          if (/(^|\/)(config|configs|\.github|\.vscode)\//i.test(path)) score += 2500;
        }
        if (explicitPythonTask && extension === "py") score += 18000;
        if (explicitPhpTask && extension === "php") score += 18000;
        if (/(^|\/)(package\.json|index\.[a-z0-9]+|main\.[a-z0-9]+|app\.[a-z0-9]+)$/i.test(path) && sourceExtensions.concat(["html", "htm", "css"]).includes(extension)) score += 12;
        if (/(game|player|character|scene|canvas|audio|sound|route|page|component)/i.test(path)) score += 5;

        for (const term of terms) {
          if (path.includes(term)) score += 8;
          if (file.content.toLowerCase().includes(term)) score += 2;
        }
        return { file, index, score };
      }).sort((a, b) => b.score - a.score || a.index - b.index);
      const contextFiles: WorkspaceFile[] = [];
      let contextSize = 0;
      for (const { file } of rankedFiles) {
        const isActiveFile = file.path === activeFilePath;
        const isEntryHtml = /(^|\/)index\.html?$/i.test(file.path);
        const maxFileSize = isActiveFile || (visualInterfaceTask && isEntryHtml) ? 70000 : 12000;
        if (file.content.length > maxFileSize || contextFiles.length >= 18 ||
            contextSize + file.content.length > 90000) continue;
        contextFiles.push({ path: file.path, content: file.content });
        contextSize += file.content.length;
      }
      const response = await fetch(DEPOF_AI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` },
        body: JSON.stringify({ spaceId, spaceName, activeFilePath, messages: nextMessages.slice(-6).map(({ role, content }) => ({ role, content })), files: contextFiles, fileManifest, maxTokens: agentTokens.tokens }),
      });
      if (!response.ok) throw new Error(await readFunctionError(response));
      const data = await response.json();
      if (typeof data?.answer !== "string" || !data.answer.trim()) {
        throw new Error(typeof data?.error === "string" ? data.error : "Depof AI devolvió una respuesta vacía.");
      }
      const result = parseAgentResult(data.answer);
      if (result) {
        let image: AiImage | undefined;
        if (result.image) {
          try { image = await generateAiImage({ prompt: result.image.prompt, name: result.image.name || result.image.prompt.slice(0, 40), caption: result.image.caption }); }
          catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo generar la imagen."); }
        }
        setMessages((current) => [...current, { role: "assistant", content: result.answer || (image ? "Aquí tienes tu imagen." : "He preparado los cambios solicitados."), image }]);
        setPendingChanges(result.changes);
        setPendingPublish(result.publish);
      } else {
        setError("Depof AI devolvió una respuesta que no se pudo convertir en cambios para la web. No se mostró código crudo ni se aplicó ningún cambio. Inténtalo de nuevo.");
      }
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "No se pudo conectar con Depof AI. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside aria-label="Panel de Depof AI" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[420px] flex-col border-l bg-background text-foreground shadow-2xl">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">Depof AI</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && <div className="rounded-xl border bg-card p-3 text-sm leading-relaxed">Soy Depof AI. Cuéntame qué quieres crear o mejorar en tu espacio.</div>}
        {messages.map((item, index) => (
          <div key={index} className={item.role === "user"
            ? "ml-8 animate-in fade-in slide-in-from-bottom-2 duration-300 rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"
            : "mr-3 animate-in fade-in slide-in-from-bottom-2 duration-500 rounded-xl border bg-card px-3 py-2"}>
            {item.role === "assistant" ? <><MarkdownResponse content={item.content} />{item.image && <GeneratedImageCard image={item.image} dark={false} onSave={saveImage} saveLabel="Guardar en el espacio" />}</> : <p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p>}
          </div>
        ))}
        {loading && (
          <div className="mr-3 flex animate-in fade-in slide-in-from-bottom-2 items-center gap-2 rounded-xl border bg-muted px-3 py-3 text-sm text-muted-foreground">
            <span>Depof AI está preparando tu respuesta</span>
            <span className="flex gap-1" aria-hidden="true"><i className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-.2s]" /><i className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-.1s]" /><i className="size-1.5 animate-bounce rounded-full bg-current" /></span>
          </div>
        )}
        {pendingPublish && (
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
            <b className="block">Autorizar publicación</b>
            <p className="mt-1 text-muted-foreground">Espacio: <b>{spaceName}</b></p>
            <p className="mt-1 break-all font-mono text-xs">depof.lovable.app/p/{pendingPublish.domain}</p>
            <p className="mt-2 text-muted-foreground">Al aceptar, Depof publicará este espacio con la dirección indicada.</p>
            <Button size="sm" className="mt-3 w-full" disabled={loading} onClick={() => {
              onRequestPublish(pendingPublish.domain);
              setPendingPublish(null);
            }}>Aceptar y publicar</Button>
          </div>
        )}
        {pendingChanges.length > 0 && (
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
            <b className="block">Cambios preparados</b>
            <p className="mt-1 text-muted-foreground">Depof AI ha preparado {pendingChanges.length} cambio(s). Al enviarlos, quedarán pendientes de autorización del propietario.</p>
            <ul className="my-2 list-disc pl-5">
              {pendingChanges.map((change, index) => <li key={index}><code>{change.path}</code> · {change.action === "update" ? "Editar" : change.action === "create" ? "Crear" : "Eliminar"}</li>)}
            </ul>
            <Button size="sm" className="mt-1 w-full" disabled={applying || loading} onClick={async () => {
              setApplying(true);
              setError("");
              try {
                await onApplyChanges(pendingChanges);
                setPendingChanges([]);
                setMessages((current) => [...current, { role: "assistant", content: "Cambios enviados a la sección «Cambios». El propietario debe autorizarlos antes de aplicarse." }]);
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "No se pudieron aplicar los cambios.");
              } finally {
                setApplying(false);
              }
            }}>{applying ? "Enviando cambios…" : "Publish Changes"}</Button>
          </div>
        )}
        {error && <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive"><b className="mb-1 block">No se pudo completar la solicitud</b>{error}</div>}
      </div>
      <form onSubmit={sendMessage} className="shrink-0 border-t p-3">
        <label htmlFor="depof-ai-message" className="sr-only">Mensaje para Depof AI</label>
        <div className="relative">
          <TypingPlaceholder show={!message && !loading} phrases={TYPING_IDEAS} className="left-3 right-3 top-3 text-sm leading-5 text-muted-foreground" />
          <textarea id="depof-ai-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={3} disabled={loading} className="relative w-full resize-none rounded-lg border bg-transparent p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2"><TokenPicker isPro={isPro} value={agentTokens.tokens} onChange={agentTokens.choose} /><Button type="submit" size="sm" disabled={!message.trim() || loading}>{loading ? "Enviando…" : "Enviar"}</Button></div>
      </form>
    </aside>
  );
}
