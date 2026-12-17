import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Copy, KeyRound, X } from "lucide-react";

const PROJECT_URL = "https://gcvxwimitqytrracyjlt.supabase.co";
const PROJECT_HOST = "db.gcvxwimitqytrracyjlt.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh";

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

  const example = `// Llama al proxy de Depof. La API Key nunca se envía al navegador.
const response = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-ai-proxy", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    spaceId: "${spaceId}",
    keyName: "${name.trim() || "GROQ_API_KEY"}",
    provider: "groq",
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: "Hola" }]
  })
});
const data = await response.json();
console.log(data.choices?.[0]?.message?.content);`;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="API Key">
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
                <p className="font-medium">Ejemplo de configuración</p>
                <pre className="overflow-x-auto whitespace-pre-wrap break-words text-xs">{example}</pre>
                <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(example)}><Copy className="size-4" />Copiar ejemplo</Button>
              </div>
              <div className="space-y-1 rounded-md border p-3">
                <p className="font-medium">Proyecto Supabase</p>
                <p className="break-all font-mono text-xs">{PROJECT_HOST}</p>
                <p className="break-all text-xs text-muted-foreground">{PROJECT_URL}</p>
                <p className="text-xs text-muted-foreground">Espacio: {spaceId}</p>
              </div>
              <p className="text-xs text-muted-foreground">La clave permanece en el servidor. El proxy acepta Groq y OpenAI. Atención: como no requiere inicio de sesión, cualquiera que conozca el identificador del espacio y el nombre de la clave podría consumirla.</p>
              <Button className="w-full" onClick={onClose}>Listo</Button>
            </div>
          )}
        </div>
      )}
      {loading && (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-white text-slate-900" aria-live="polite">
          <div className="flex items-center gap-3" aria-label="Guardando">
            <span className="size-5 animate-bounce rounded-full bg-slate-800 [animation-delay:-0.3s]" />
            <span className="size-5 animate-bounce rounded-full bg-slate-800 [animation-delay:-0.15s]" />
            <span className="size-5 animate-bounce rounded-full bg-slate-800" />
          </div>
        </div>
      )}
    </div>
  );
}
