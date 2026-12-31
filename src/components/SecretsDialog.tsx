import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { saveSecret } from "@/lib/secrets.functions";
import { accountAccessToken } from "@/lib/user";
import { Button } from "@/components/ui/button";
import groq from "@/assets/groq.png.asset.json";
import { Loader2, X, Copy } from "lucide-react";

export function SecretsDialog({ spaceId, owner, onClose, onSaved }: { spaceId: string; owner: string; onClose: () => void; onSaved: () => void }) {
  const save = useServerFn(saveSecret);
  const [picked, setPicked] = useState(false);
  const [name, setName] = useState("GROQ_API_KEY");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const submit = async () => {
    setErr(""); setLoading(true);
    try {
      const accessToken = await accountAccessToken();
      if (!accessToken) throw new Error("Inicia sesión en Depof antes de guardar secretos.");
      const [r] = await Promise.all([save({ data: { spaceId, owner, name, value, accessToken } }), new Promise((ok) => setTimeout(ok, 7000))]);
      if (r.error) setErr(r.error); else { setToken(r.token); onSaved(); }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "No se pudo guardar el secreto.");
    } finally {
      setLoading(false);
    }
  };
  const base = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="w-full max-w-md rounded-lg border bg-card p-4 text-card-foreground">
        <div className="mb-3 flex items-center justify-between"><b>Secrets</b><Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar"><X /></Button></div>
        {!picked ? (
          <button onClick={() => setPicked(true)} className="flex w-full items-center gap-3 rounded border bg-white p-3 hover:ring-2 hover:ring-primary">
            <img src={groq.url} alt="Groq" className="h-8 w-auto" /><span className="text-sm text-black">Conectar Groq</span>
          </button>
        ) : token ? (
          <div className="space-y-2 text-sm">
            <p>✅ Tu token de depof:</p>
            <div className="flex gap-1"><code className="min-w-0 flex-1 break-all rounded bg-muted p-2 text-xs">{token}</code>
              <Button size="icon" onClick={() => navigator.clipboard.writeText(token)} aria-label="Copiar"><Copy /></Button></div>
            <p className="text-muted-foreground">Úsalo en tu web en vez de la clave de Groq:</p>
            <pre className="overflow-auto rounded bg-muted p-2 text-xs">{`fetch("${base}/api/public/groq/chat/completions", {
  method: "POST",
  headers: { "Authorization": "Bearer ${token}", "Content-Type": "application/json" },
  body: JSON.stringify({ model: "openai/gpt-oss-20b", messages: [{ role: "user", content: "Hola" }] })
})`}</pre>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center gap-2 py-8"><Loader2 className="size-10 animate-spin text-primary" /><span className="text-sm">Creando token…</span></div>
        ) : (
          <div className="space-y-2">
            <input className="w-full rounded border bg-background p-2 text-sm" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="w-full rounded border bg-background p-2 text-sm" type="password" placeholder="Valor (gsk_...)" value={value} onChange={(e) => setValue(e.target.value)} />
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Button className="w-full" disabled={!name.trim() || !value} onClick={submit}>Save</Button>
          </div>
        )}
      </div>
    </div>
  );
}
