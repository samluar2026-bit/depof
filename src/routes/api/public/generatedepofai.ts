// GenerateDepofai para cualquier web (también fuera de Depof): CORS abierto.
//   <script src="https://depof.lovable.app/api/public/generatedepofai"></script>
//   <script>GenerateDepofai.text("Hola").then(console.log);</script>
// La configuración es automática: el runtime la consulta en Supabase Depof (Gemini con su GEMINI_API_KEY).
// GET ?formato=json → redirige a la configuración automática actual.
import { createFileRoute } from "@tanstack/react-router";
import { GENERATE_CONFIG_URL, generateDepofaiRuntimeJs } from "@/lib/generateDepofai";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" };

export const Route = createFileRoute("/api/public/generatedepofai")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => {
        if (new URL(request.url).searchParams.get("formato") === "json") {
          return new Response(null, { status: 302, headers: { ...CORS, Location: GENERATE_CONFIG_URL } });
        }
        return new Response(generateDepofaiRuntimeJs(), { headers: { ...CORS, "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" } });
      },
    },
  },
});
