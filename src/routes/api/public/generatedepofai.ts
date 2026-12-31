// GenerateDepofai para cualquier web (también fuera de Depof): CORS abierto.
//   <script src="https://depof.lovable.app/api/public/generatedepofai"></script>
//   <script>GenerateDepofai.configure({ tono: "divertido" }); GenerateDepofai.text("Hola").then(console.log);</script>
// GET ?config={...json...} → arranca con esa configuración. GET ?formato=json → devuelve la configuración inicial.
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_GENERATE_CONFIG, generateDepofaiRuntimeJs, normalizeGenerateConfig } from "@/lib/generateDepofai";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" };

export const Route = createFileRoute("/api/public/generatedepofai")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        let config = DEFAULT_GENERATE_CONFIG;
        const raw = params.get("config");
        if (raw && raw.length < 8000) { try { config = normalizeGenerateConfig(JSON.parse(raw)); } catch { /* usa la inicial */ } }
        if (params.get("formato") === "json") {
          return new Response(JSON.stringify(config, null, 2), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
        }
        return new Response(generateDepofaiRuntimeJs(config), { headers: { ...CORS, "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" } });
      },
    },
  },
});
