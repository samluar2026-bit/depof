import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Copy, KeyRound, X } from "lucide-react";

const PROJECT_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
const PROJECT_HOST = "db.gcvxwimitqytrracyjlt.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

const TEXT_PROVIDERS = "groq, openai, gemini, anthropic, openrouter, mistral, deepseek, xai, together, fireworks, cerebras, perplexity, deepinfra, sambanova, nvidia, huggingface, cohere, moonshot, qwen, zai, novita, hyperbolic, nebius, github";
const IMAGE_PROVIDERS = "openai, gemini, xai, openrouter, together, deepinfra, nebius, huggingface, replicate, fal, recraft";
const guessProvider = (keyName: string) => {
  const k = keyName.toUpperCase();
  const map: [string, string][] = [["GROQ", "groq"], ["OPENAI", "openai"], ["GEMINI", "gemini"], ["GOOGLE", "gemini"], ["ANTHROPIC", "anthropic"], ["CLAUDE", "anthropic"], ["OPENROUTER", "openrouter"], ["MISTRAL", "mistral"], ["DEEPSEEK", "deepseek"], ["XAI", "xai"], ["GROK", "xai"], ["TOGETHER", "together"], ["FIREWORKS", "fireworks"], ["CEREBRAS", "cerebras"], ["PERPLEXITY", "perplexity"], ["DEEPINFRA", "deepinfra"], ["SAMBANOVA", "sambanova"], ["NVIDIA", "nvidia"], ["HF", "huggingface"], ["HUGGING", "huggingface"], ["COHERE", "cohere"], ["MOONSHOT", "moonshot"], ["KIMI", "moonshot"], ["DASHSCOPE", "qwen"], ["QWEN", "qwen"], ["ZAI", "zai"], ["GLM", "zai"], ["NOVITA", "novita"], ["HYPERBOLIC", "hyperbolic"], ["NEBIUS", "nebius"], ["GITHUB", "github"], ["REPLICATE", "replicate"], ["FAL", "fal"], ["RECRAFT", "recraft"]];
  return map.find(([w]) => k.includes(w))?.[1] ?? "groq";
};

export function APIKeysDialog({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${PROJECT_URL}/functions/v1/depof-api-keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: PUBLISHABLE_KEY },
        body: JSON.stringify({ spaceId, name: name.trim(), value }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || `Error ${response.status}`);
      setValue("");
      await new Promise((resolve) => setTimeout(resolve, 30000));
      setComplete(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setLoading(false);
    }
  };

  const provider = guessProvider(name.trim() || "GROQ_API_KEY");
  const imageExample = `// Proxy de imágenes de Depof: genera imágenes con tu API Key guardada.
// Proveedores de imágenes: ${IMAGE_PROVIDERS}
const response = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai-proxy", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    type: "image",
    spaceId: "${spaceId}",
    keyName: "${name.trim() || "OPENAI_API_KEY"}",
    provider: "${["openai", "gemini", "xai", "openrouter", "together", "deepinfra", "nebius", "huggingface", "replicate", "fal", "recraft"].includes(provider) ? provider : "openai"}",
    model: "TU_MODELO_DE_IMAGENES",
    prompt: "Un gato astronauta, estilo ilustración",
    size: "1024x1024",
    n: 1
  })
});
const data = await response.json();
if (!response.ok) throw new Error(data.error?.message || data.error || "Error del proxy");
const img = data.data[0];
const src = img.b64_json ? "data:image/png;base64," + img.b64_json : img.url;
document.querySelector("img").src = src;

// Lista de proveedores y modelos de ejemplo: GET a la misma URL.`;

  const example = `// Proxy de IA de Depof: texto y análisis de imágenes (image_url).
// Proveedores de texto: ${TEXT_PROVIDERS}
// La API Key permanece guardada en el servidor.
const response = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai-proxy", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    spaceId: "${spaceId}",
    keyName: "${name.trim() || "GROQ_API_KEY"}",
    provider: "${provider}",
    model: "TU_MODELO_COMPATIBLE_CON_VISION",
    messages: [{
      role: "user",
      content: [
        { type: "text", text: "Describe lo que aparece en esta imagen." },
        {
          type: "image_url",
          image_url: {
            url: "https://example.com/imagen.jpg",
            detail: "auto"
          }
        }
      ]
    }]
  })
});
const data = await response.json();
if (!response.ok) throw new Error(data.error?.message || data.error || "Error del proxy");
console.log(data.choices?.[0]?.message?.content);

// Para mensajes solo de texto, content también puede ser una cadena normal.`;

  const toolsExample = "// Proxy independiente para herramientas (tools).\n// Este ejemplo ejecuta la herramienta en tu web y devuelve el resultado al modelo.\nconst TOOLS_PROXY_URL = \"https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-tools-proxy\";\nconst TOOLS_CONFIG = {\n  spaceId: \"__SPACE_ID__\",\n  keyName: \"__KEY_NAME__\",\n  provider: \"__PROVIDER__\",\n  model: \"TU_MODELO\"\n};\n\nconst tools = [{\n  type: \"function\",\n  function: {\n    name: \"sum_numbers\",\n    description: \"Suma dos números\",\n    parameters: {\n      type: \"object\",\n      properties: {\n        a: { type: \"number\" },\n        b: { type: \"number\" }\n      },\n      required: [\"a\", \"b\"],\n      additionalProperties: false\n    }\n  }\n}];\n\nasync function sendMessageWithTools(text) {\n  const messages = [{ role: \"user\", content: text }];\n\n  for (let step = 0; step < 4; step++) {\n    const response = await fetch(TOOLS_PROXY_URL, {\n      method: \"POST\",\n      headers: { \"Content-Type\": \"application/json\" },\n      body: JSON.stringify({\n        ...TOOLS_CONFIG,\n        messages,\n        tools,\n        tool_choice: \"auto\"\n      })\n    });\n\n    const data = await response.json();\n    if (!response.ok) throw new Error(data.error || \"Error del proxy de tools\");\n\n    const message = data.choices?.[0]?.message;\n    if (!message) throw new Error(\"La IA no devolvió un mensaje válido\");\n\n    if (!message.tool_calls?.length) {\n      return message.content || \"La IA no devolvió texto.\";\n    }\n\n    messages.push(message);\n\n    for (const call of message.tool_calls) {\n      const args = JSON.parse(call.function.arguments || \"{}\");\n      let result;\n\n      if (call.function.name === \"sum_numbers\") {\n        if (typeof args.a !== \"number\" || typeof args.b !== \"number\") {\n          throw new Error(\"Argumentos no válidos para sum_numbers\");\n        }\n        result = { result: args.a + args.b };\n      } else {\n        throw new Error(\"Herramienta no permitida: \" + call.function.name);\n      }\n\n      messages.push({\n        role: \"tool\",\n        tool_call_id: call.id,\n        content: JSON.stringify(result)\n      });\n    }\n  }\n\n  throw new Error(\"Se alcanzó el límite de pasos de herramientas\");\n}"
    .replaceAll("__SPACE_ID__", spaceId)
    .replaceAll("__KEY_NAME__", name.trim() || "GROQ_API_KEY")
    .replaceAll("__PROVIDER__", provider);

  return (
    <div className="relative min-h-[55dvh] w-full">
      {!loading && (
        <div className="w-full max-w-lg rounded-xl border bg-card p-4 text-card-foreground shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2"><KeyRound className="size-5 text-primary" /><h2 className="font-semibold">API Key</h2></div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar"><X /></Button>
          </div>
          {!complete ? (
            <div className="space-y-3">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Name</span>
                <input className="h-10 w-full rounded-md border bg-background px-3 font-mono text-sm" placeholder="GROQ_API_KEY" value={name} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} autoCapitalize="characters" />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Value</span>
                <input className="h-10 w-full rounded-md border bg-background px-3 font-mono text-sm" type="password" autoComplete="off" placeholder="Pega aquí tu API Key" value={value} onChange={(e) => setValue(e.target.value)} />
              </label>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button className="w-full" disabled={!name.trim() || !value || loading} onClick={() => void save()}>Save</Button>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-2 text-base font-semibold"><Check className="size-5 text-green-600" />Completado</div>
              <p>Ahora configúralo en tus archivos donde quieras.</p>
              <div className="space-y-2 rounded-md bg-muted p-3">
                <p className="font-medium">Proxy de IA (texto e imágenes)</p>
                <pre className="overflow-x-auto whitespace-pre-wrap break-words text-xs">{example}</pre>
                <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(example)}><Copy className="size-4" />Copiar ejemplo</Button>
              </div>
              <div className="space-y-2 rounded-md bg-muted p-3">
                <p className="font-medium">Proxy de imágenes (generar)</p>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">{imageExample}</pre>
                <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(imageExample)}><Copy className="size-4" />Copiar ejemplo de imágenes</Button>
              </div>
              <div className="space-y-2 rounded-md bg-muted p-3">
                <p className="font-medium">Proxy de herramientas (Tools)</p>
                <p className="text-xs text-muted-foreground">Servidor independiente: depof-tools-proxy. Acepta los mismos proveedores de texto.</p>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">{toolsExample}</pre>
                <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(toolsExample)}><Copy className="size-4" />Copiar ejemplo de tools</Button>
              </div>
              <div className="space-y-1 rounded-md border p-3">
                <p className="font-medium">Proyecto Supabase</p>
                <p className="break-all font-mono text-xs">{PROJECT_HOST}</p>
                <p className="break-all text-xs text-muted-foreground">{PROJECT_URL}</p>
                <p className="text-xs text-muted-foreground">Espacio: {spaceId}</p>
              </div>
              <p className="text-xs text-muted-foreground">La clave permanece en el servidor. Texto: {TEXT_PROVIDERS}. Imágenes: {IMAGE_PROVIDERS}. Atención: como no requiere inicio de sesión, cualquiera que conozca el identificador del espacio y el nombre de la clave podría consumirla.</p>
              <Button className="w-full" onClick={onClose}>Listo</Button>
            </div>
          )}
        </div>
      )}
      {loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#050807] text-white" aria-live="polite">
          <div className="flex items-center gap-3" aria-label="Guardando">
            <span className="size-5 animate-[bounce_1.4s_infinite] rounded-full bg-[#8af5c5] [animation-delay:-0.3s]" />
            <span className="size-5 animate-[bounce_1.4s_infinite] rounded-full bg-[#8af5c5] [animation-delay:-0.15s]" />
            <span className="size-5 animate-[bounce_1.4s_infinite] rounded-full bg-[#8af5c5]" />
          </div>
        </div>
      )}
    </div>
  );
}
