// Puente de la terminal del espacio: manda el comando a la herramienta
// depofbash_comande de depof mcp (node, npm y bash integrados) y devuelve la salida.
import { createFileRoute } from "@tanstack/react-router";

const MCP_URL = "https://depofmcp.lovable.app/mcp";
const TIMEOUT_MS = 70_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

// La respuesta del MCP puede venir como JSON o como eventos (text/event-stream).
function parseRpc(text: string): any {
  const t = text.trim();
  if (t.startsWith("{")) return JSON.parse(t);
  const lines = t.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
  for (let i = lines.length - 1; i >= 0; i--) { try { const m = JSON.parse(lines[i] ?? ""); if (m && ("result" in m || "error" in m)) return m; } catch { /* siguiente */ } }
  throw new Error("Respuesta del MCP no válida");
}

export const Route = createFileRoute("/api/public/terminal")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any;
        try { body = await request.json(); } catch { return json({ error: "Petición no válida" }, 400); }
        const spaceId = String(body?.space_id ?? "");
        const command = String(body?.command ?? "");
        const userName = String(body?.user_name ?? "").trim();
        const cwd = typeof body?.cwd === "string" ? body.cwd.slice(0, 1024) : undefined;
        if (!UUID.test(spaceId)) return json({ error: "Espacio no válido" }, 400);
        if (!command.trim() || command.length > 8000) return json({ error: "Comando vacío o demasiado largo" }, 400);
        if (!userName || userName.length > 80) return json({ error: "Entra con tu nombre de depof" }, 400);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
          const res = await fetch(MCP_URL, {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
            body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name: "depofbash_comande", arguments: { space_id: spaceId, command, user_name: userName, motor: "servidor", ...(cwd ? { cwd } : {}) } } }),
          });
          const text = await res.text();
          if (!res.ok) return json({ error: `El MCP respondió ${res.status}` }, 502);
          const rpc = parseRpc(text);
          if (rpc.error) return json({ error: rpc.error.message || "Error del MCP" }, 502);
          const content = rpc.result?.content?.find((c: any) => c?.type === "text")?.text ?? "";
          let data: any;
          try { data = JSON.parse(content); } catch { return json({ output: content, exit_code: rpc.result?.isError ? 1 : 0 }); }
          return json({ output: String(data.output ?? data.error ?? ""), exit_code: Number(data.exit_code ?? (rpc.result?.isError ? 1 : 0)), cwd: data.cwd ?? null, note: data.note ?? null, role: data.role ?? null, changes: data.changes ?? null });
        } catch (e) {
          const aborted = e instanceof Error && e.name === "AbortError";
          return json({ error: aborted ? "El comando tardó demasiado (más de 70 s)." : "No se pudo conectar con la terminal de depof mcp." }, 504);
        } finally { clearTimeout(timer); }
      },
    },
  },
});
