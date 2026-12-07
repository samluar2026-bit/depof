export type PreviewFile = { path: string; content: string };

const PREVIEW_STORAGE_SHIM = `<script>
(() => {
  const createMemoryStorage = () => {
    const values = new Map();
    return {
      get length() { return values.size; },
      key(index) { return Array.from(values.keys())[index] ?? null; },
      getItem(key) {
        const normalizedKey = String(key);
        return values.has(normalizedKey) ? values.get(normalizedKey) : null;
      },
      setItem(key, value) { values.set(String(key), String(value)); },
      removeItem(key) { values.delete(String(key)); },
      clear() { values.clear(); },
    };
  };

  try {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
  } catch (error) {
    console.error("Depof preview storage could not be initialized", error);
  }
})();
</script>`;

export function buildPreview(files: PreviewFile[], current: PreviewFile | undefined) {
  const get = (p: string) => files.find((f) => f.path === p)?.content;
  const html = get("index.html") ?? (current?.path.endsWith(".html") ? current.content : undefined);
  const css = files.filter((f) => f.path.endsWith(".css")).map((f) => f.content).join("\n");
  const js = files.filter((f) => f.path.endsWith(".js")).map((f) => f.content).join("\n");
  if (html !== undefined) return `${PREVIEW_STORAGE_SHIM}<style>${css}</style>${html}<script>${js.replace(/<\/script/gi, "<\\/script")}</script>`;
  const esc = (current?.content ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<pre style="font-family:monospace;padding:16px">${esc || "Crea un index.html para ver tu web."}</pre>`;
}

