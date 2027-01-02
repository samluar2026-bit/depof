import { createServerFn } from "@tanstack/react-start";
import { withWatermark, watermarkScript, type Watermark } from "./depofWatermark";
import { z } from "zod";
import { buildPreview, inlinePublicAssets, normalizeHtmlFiles } from "./preview";
import { withGameDependencies } from "./previewExtras";
import { authGatePage, serverAuthEnabled, siteHtmlModule } from "./serverAuthGate";
import { anyEdgeOn, edgeFromFiles, edgeRuntimeScript } from "./depofEdge";
import { ENV_SCRIPT_PATH, envScript, withEnvBuild } from "./depofEnv";
import { withAuthGate } from "./depofAuthGate";
import { nextServerFiles } from "./depofServerApi";
import { injectDepofResumer } from "./depofResumerEmbed";

const accessSnapshotSchema = z.object({
  space: z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
    owner_name: z.string().trim().min(1).max(100),
  }),
  members: z.array(z.object({
    user_name: z.string().trim().min(1).max(100),
    status: z.string().trim().min(1).max(40),
  })).max(500),
});

const publishSnapshotSchema = accessSnapshotSchema.extend({
  files: z.array(z.object({
    path: z.string().trim().min(1).max(1000),
    is_folder: z.boolean(),
    content: z.string().nullable(),
  })).max(500),
});

type PublishFile = { path: string; content: string };

function withResumerEmbed(html: string, inputFiles: PublishFile[], spaceId?: string): string {
  if (!spaceId) return html;
  const meta = inputFiles.find((file) => file.path === ".depof/resumer.json");
  let enabled = false;
  try { enabled = JSON.parse(meta?.content ?? "{}").enabled === true; } catch { /* */ }
  return enabled ? injectDepofResumer(html, spaceId, "Web publicada", inputFiles) : html;
}

// Ajuste de pantalla oculto para "Publicar con servidor": deja bajar hasta el final en cualquier
// pantalla o DPI y agranda un poco (5 %) en tablets. No se ve ningún aviso ni cambia el diseño.
const SCREEN_FIT = '<style id="depof-screen-fit">html,body{overflow-y:auto!important;-webkit-text-size-adjust:100%;text-size-adjust:100%}@media (min-width:768px) and (max-width:1279px){html{zoom:1.05}}</style>';
function withScreenFit(html: string) {
  const viewport = /name=["']viewport["']/i.test(html) ? "" : '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
  const tags = viewport + SCREEN_FIT;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + tags);
  return tags + html;
}

// Variables del servidor guardadas en Depof: añade depof-env.mjs y lo ejecuta antes de "next build".
function withDepofEnv(files: PublishFile[], spaceId: string | undefined, enabled: boolean): PublishFile[] {
  if (!enabled || !spaceId) return files;
  const out = files.filter((file) => file.path !== ENV_SCRIPT_PATH).map((file) => {
    if (file.path !== "package.json") return file;
    return { ...file, content: JSON.stringify(withEnvBuild(JSON.parse(file.content)), null, 2) };
  });
  out.push({ path: ENV_SCRIPT_PATH, content: envScript(spaceId) });
  return out;
}

// Imágenes, audios y vídeos de public/assets en «Publicar con servidor»: Depof los guarda como data URL,
// que GitHub/Vercel no pueden servir como archivo. La web publicada los pide a Depof con rewrites de
// /assets/* → la URL pública del archivo en Depof (sirve los bytes reales con su tipo y CORS).
const DEPOF_ORIGIN = "https://depof.lovable.app";
export function assetRewrites(spaceId: string) {
  const destination = `${DEPOF_ORIGIN}/api/public/preview/${spaceId}/assets/:path*`;
  return [
    { source: "/assets/:path*", destination },
    { source: "/public/assets/:path*", destination },
  ];
}
// Proyectos propios (TanStack/Next): añade los rewrites a vercel.json sin pisar los que ya tenga.
// Vercel solo aplica un rewrite si no existe un archivo real con esa ruta (no toca /assets del build).
function withAssetRewrites(files: PublishFile[], spaceId?: string): PublishFile[] {
  // La web estática que genera Depof ya los lleva en next.config.mjs.
  if (!spaceId || files.some((file) => file.path === "next.config.mjs" && file.content.includes("/api/public/preview/"))) return files;
  const existing = files.find((file) => file.path === "vercel.json");
  let config: Record<string, unknown> = {};
  if (existing) {
    try { config = JSON.parse(existing.content); } catch { return files; }
  }
  const current = Array.isArray(config["rewrites"]) ? config["rewrites"] as { source?: string }[] : [];
  const extra = assetRewrites(spaceId).filter((rule) => !current.some((item) => item?.source === rule.source));
  if (!extra.length) return files;
  const content = JSON.stringify({ ...config, rewrites: [...extra, ...current] }, null, 2);
  return existing ? files.map((file) => file.path === "vercel.json" ? { ...file, content } : file) : [...files, { path: "vercel.json", content }];
}

export function prepareNextJsProject(inputFiles: PublishFile[], authSpaceId: string | null = null, spaceId?: string, withEnv = false, watermark: Watermark | null = null): PublishFile[] {
  return withDepofEnv(withAssetRewrites(prepareNextJsProjectBase(inputFiles, authSpaceId, spaceId, watermark), spaceId), spaceId, withEnv);
}

function prepareNextJsProjectBase(inputFiles: PublishFile[], authSpaceId: string | null = null, spaceId?: string, watermark: Watermark | null = null): PublishFile[] {
  const files = normalizeHtmlFiles(inputFiles.map((file) => ({ ...file })));
  const manifestFile = files.find((file) => file.path === "package.json");
  let manifest: Record<string, any> = {};
  if (manifestFile) {
    try { manifest = JSON.parse(manifestFile.content); }
    catch { throw new Error("El package.json del espacio no contiene JSON válido."); }
  }
  const dependencies = { ...(manifest["dependencies"] ?? {}), ...(manifest["devDependencies"] ?? {}) };
  const hasTanStackStart = typeof dependencies["@tanstack/react-start"] === "string" ||
    typeof dependencies["@tanstack/start"] === "string";
  const hasTanStackRouter = typeof dependencies["@tanstack/react-router"] === "string" ||
    typeof dependencies["@tanstack/router-plugin"] === "string";
  const hasTanStackEntry = files.some((file) =>
    /^(src\/)?(routes\/__root|routes\/index|router|main)\.(tsx|ts|jsx|js)$/.test(file.path)
  );
  if ((hasTanStackStart || hasTanStackRouter) && hasTanStackEntry) {
    // Conserva la aplicación TanStack y su configuración Vite para que Vercel detecte su runtime nativo.
    // Con depof.auth activado no se rechaza: se añade el inicio de sesión de depof.auth al proyecto.
    const keptFiles = files.filter((file) =>
      !file.path.startsWith(".") &&
      !/(^|\/)\.env(?:\.|$)/i.test(file.path) &&
      !/(^|\/)(node_modules|\.git)(\/|$)/i.test(file.path) &&
      !/(^|\/)(package-lock\.json|bun\.lockb?|pnpm-lock\.yaml|yarn\.lock)$/i.test(file.path)
    );
    let safeFiles = authSpaceId ? withAuthGate(keptFiles, authSpaceId) : keptFiles;
    // La app TanStack propia también recibe la marca de agua en su documento HTML de entrada.
    safeFiles = safeFiles.map((file) => file.path === "index.html"
      ? { ...file, content: withResumerEmbed(withWatermark(file.content, spaceId, watermark), inputFiles, spaceId) }
      : file);
    const withGames = withGameDependencies(
      manifest,
      safeFiles.filter((file) => /\.(?:[cm]?[jt]sx?)$/.test(file.path)).map((file) => file.content)
    );
    return withGames === manifest
      ? safeFiles
      : safeFiles.map((file) => file.path === "package.json"
        ? { ...file, content: JSON.stringify(withGames, null, 2) }
        : file);
  }

  const hasNextDependency = typeof dependencies.next === "string" ||
    typeof dependencies.next === "undefined" && typeof manifest["devDependencies"]?.next === "string";
  const hasNextEntry = files.some((file) => /^(app|src\/app|pages|src\/pages)\/(page|index)\.(tsx|ts|jsx|js)$/.test(file.path));
  if (hasNextDependency && hasNextEntry) {
    // Con depof.auth activado no se rechaza: se añade el inicio de sesión de depof.auth al proyecto Next.js.
    let nextFiles = authSpaceId ? withAuthGate(files, authSpaceId) : files;
    // Next.js 15.3+ ejecuta instrumentation-client.ts en todas las páginas.
    // Se añade la marca sin reemplazar layouts, _app ni componentes del proyecto.
    if (spaceId && watermark && watermark.show) {
      const script = watermarkScript(spaceId, watermark)
        .replace(/^<script[^>]*>/i, "")
        .replace(/<\/script>\s*$/i, "");
      const instrumentation = nextFiles.find((file) => file.path === "instrumentation-client.ts");
      nextFiles = instrumentation
        ? nextFiles.map((file) => file.path === "instrumentation-client.ts"
            ? { ...file, content: file.content + "\n\n// Marca de agua de Depof\n" + script + "\n" }
            : file)
        : [...nextFiles, { path: "instrumentation-client.ts", content: "// Marca de agua de Depof\n" + script + "\n" }];
    }
    // Phaser, Three.js, PixiJS, Rapier, Matter.js o GSAP importados sin declarar: se añaden al package.json para que npm los instale.
    const withGames = withGameDependencies(manifest, nextFiles.filter((file) => /\.(?:[cm]?[jt]sx?)$/.test(file.path)).map((file) => file.content));
    return withGames === manifest ? nextFiles : nextFiles.map((file) => file.path === "package.json" ? { ...file, content: JSON.stringify(withGames, null, 2) } : file);
  }

  const entry = files.find((file) => file.path === "index.html");
  if (!entry) {
    throw new Error("Este espacio no tiene index.html ni una estructura Next.js reconocible. No se publicó para evitar generar una web vacía.");
  }

  const generated: PublishFile[] = [];
  // Rutas de servidor del espacio (api/*.ts, app/api/**/route.ts): pasan a ser rutas reales de Next.js
  // en Vercel (Vercel AI SDK, fetch a APIs con claves, etc.). Su código no se copia a public/.
  const server = nextServerFiles(files, dependencies);
  const reserved = new Set(["package.json", "app/layout.tsx", "app/page.tsx", "next.config.mjs", "tsconfig.json"]);
  const publicFiles = files.filter((file) => {
    if (server.sources.has(file.path.replace(/^\/+/, ""))) return false;
    if (reserved.has(file.path) || file.path.startsWith(".") || file.path.startsWith(".env") ||
        /(^|\/)\.env(?:\.|$)/i.test(file.path) ||
        /(^|\/)(node_modules|\.git)(\/|$)/i.test(file.path) ||
        /(^|\/)(package-lock\.json|bun\.lockb?|pnpm-lock\.yaml|yarn\.lock|README\.md|AGENTS\.md)$/i.test(file.path) ||
        /\.(py|md|mdx)$/i.test(file.path)) return false;
    return true;
  });

  // Depof Cloudflare y Redis también en "Publicar con servidor": mismo runtime (caché, sesiones, depof.kv,
  // protección de formularios, DNS prefetch, distribución) y cabeceras reales de CDN/seguridad en Next.js.
  const edge = edgeFromFiles(inputFiles);
  const edgeScript = anyEdgeOn(edge) && spaceId ? edgeRuntimeScript(edge, spaceId) : "";
  const injectEdge = (html: string) => !edgeScript ? html : /<head\b[^>]*>/i.test(html)
    ? html.replace(/<head\b[^>]*>/i, (tag) => tag + edgeScript)
    : edgeScript + html;
  // Marca de agua de Depof (Free siempre; Pro la suya o ninguna). Se actualiza sola desde Depof.
  const previewHtml = withResumerEmbed(withWatermark(withScreenFit(injectEdge(buildPreview(
    files.map((file) => ({ path: file.path, content: file.content })),
    undefined,
    spaceId ? { spaceId } : undefined,
  ).replace(/<script\b(?=[^>]*\bsrc=["'](?:\/|\.\/)?src\/(?:main|index)\.(?:tsx?|jsx?)["'])[^>]*>\s*<\/script>/gi, ""))), spaceId, watermark), inputFiles, spaceId);

  for (const file of publicFiles) {
    // Con depof.auth, index.html no queda público: va dentro de la página que pide iniciar sesión.
    if (authSpaceId && file.path === "index.html") continue;
    const targetPath = file.path.startsWith("public/") ? file.path : `public/${file.path}`;
    generated.push({
      path: targetPath,
      content: file.path === "index.html" ? previewHtml : file.content,
    });
  }

  generated.push({
    path: "package.json",
    content: JSON.stringify({
      name: "depof-nextjs-site",
      private: true,
      scripts: { dev: "next dev", build: "next build", start: "next start" },
      dependencies: { ...server.packages, next: "15.5.9", react: "19.1.0", "react-dom": "19.1.0" },
      devDependencies: { "@types/node": "^22.0.0", "@types/react": "^19.0.0", "@types/react-dom": "^19.0.0", typescript: "^5.8.0" }
    }, null, 2)
  });
  generated.push({
    path: "app/layout.tsx",
    content: 'import type { Metadata } from "next";\nimport type { ReactNode } from "react";\n\nexport const metadata: Metadata = { title: ' + JSON.stringify("Web publicada desde Depof") + ' };\n\nexport default function RootLayout({ children }: { children: ReactNode }) {\n  return <html lang="es"><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /></head><body style={{ margin: 0 }}>{children}</body></html>;\n}\n'
  });
  if (authSpaceId) {
    generated.push({ path: "app/site-html.ts", content: siteHtmlModule(previewHtml) });
    generated.push({ path: "app/page.tsx", content: authGatePage(authSpaceId) });
  } else generated.push({
    path: "app/page.tsx",
    content: 'export default function HomePage() {\n  return <main style={{ width: "100%", minHeight: "100dvh", overflow: "hidden" }}>\n    <iframe title="Web publicada" src="/index.html" style={{ display: "block", width: "100%", height: "100dvh", border: 0 }} />\n  </main>;\n}\n'
  });
  generated.push(...server.files);
  generated.push({
    path: "next.config.mjs",
    content: nextConfigWithEdge(edge, spaceId),
  });
  generated.push({
    path: "tsconfig.json",
    content: JSON.stringify({ compilerOptions: { target: "ES2017", lib: ["dom", "dom.iterable", "esnext"], allowJs: true, skipLibCheck: true, strict: false, noEmit: true, esModuleInterop: true, module: "esnext", moduleResolution: "bundler", resolveJsonModule: true, isolatedModules: true, jsx: "preserve", incremental: true, plugins: [{ name: "next" }] }, include: ["next-env.d.ts", ".next/types/**/*.ts", "**/*.ts", "**/*.tsx"], exclude: ["node_modules", "public"] }, null, 2)
  });
  generated.push({
    path: "next-env.d.ts",
    content: '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n\n// NOTE: This file should not be edited\n'
  });
  return generated;
}

// next.config.mjs con las opciones de Depof Cloudflare y Redis activadas en el espacio.
function nextConfigWithEdge(edge: ReturnType<typeof edgeFromFiles>, spaceId?: string) {
  const rules: { source: string; headers: { key: string; value: string }[] }[] = [];
  if (edge.cdn) {
    // CDN: recursos estáticos en la caché del CDN de Vercel y del navegador; el HTML se revalida.
    rules.push({ source: "/:all*(png|jpg|jpeg|gif|webp|avif|svg|ico|woff|woff2|ttf|otf|css|js|mjs|mp3|mp4|webm|ogg|wav)", headers: [
      { key: "Cache-Control", value: "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" },
    ] });
  }
  if (edge.cache) {
    const ttl = Math.max(15, Math.min(86400, Math.round(edge.cacheTtl || 60)));
    rules.push({ source: "/index.html", headers: [{ key: "Cache-Control", value: `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${ttl}` }] });
  }
  if (edge.protection) {
    rules.push({ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
    ] });
  }
  if (edge.dnsPrefetch) rules.push({ source: "/:path*", headers: [{ key: "X-DNS-Prefetch-Control", value: "on" }] });
  // El código de la web va compilado en public/index.html: los tipos de TypeScript no deben frenar la publicación.
  const parts: string[] = ["  typescript: { ignoreBuildErrors: true },\n  eslint: { ignoreDuringBuilds: true },"];
  if (rules.length) parts.push(`  compress: true,\n  poweredByHeader: false,\n  async headers() {\n    return ${JSON.stringify(rules, null, 2).replace(/\n/g, "\n    ")};\n  },`);
  // Assets del espacio (imágenes, audio, vídeo): se sirven desde Depof con su tipo real.
  if (spaceId) parts.push(`  async rewrites() {\n    return ${JSON.stringify(assetRewrites(spaceId), null, 2).replace(/\n/g, "\n    ")};\n  },`);
  const body = `{\n${parts.join("\n")}\n}`;
  return '/** @type {import("next").NextConfig} */\nconst nextConfig = ' + body + ';\nexport default nextConfig;\n';
}

function canPublish(snapshot: z.infer<typeof accessSnapshotSchema>, spaceId: string, userName: string) {
  return snapshot.space.id === spaceId && (
    snapshot.space.owner_name === userName ||
    snapshot.members.some((member) => member.user_name === userName && member.status === "approved")
  );
}

export const publishSpaceToGithub = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repoName: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/),
    snapshot: publishSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    let stage = "iniciar la publicación";
    try {
      stage = "validar los permisos locales del espacio";
      const { snapshot } = data;
      if (!canPublish(snapshot, data.spaceId, data.userName)) {
        return { error: "No tienes permiso para publicar este espacio." };
      }
      const space = snapshot.space;

      stage = "leer los archivos del espacio";
      const sourceFiles = snapshot.files
        .filter((file) => !file.is_folder)
        .filter((file) => !(file.path.startsWith("public/assets/") && (file.content ?? "").startsWith("data:")))
        // Las imágenes pequeñas van dentro del código; las grandes, audios y vídeos se piden a Depof (rewrites).
        .map((file) => ({ path: file.path, content: inlinePublicAssets(file.content ?? "", snapshot.files.filter((asset) => (asset.content ?? "").length <= 400_000)) }));
      if (!sourceFiles.length) return { error: "Este espacio todavía no tiene archivos para publicar." };
      stage = "comprobar depof.auth";
      const authOn = await serverAuthEnabled(space.id);
      stage = "leer las variables del servidor";
      const envCount = await (await import("./env.server")).countEnv(space.id);
      stage = "leer la marca de agua";
      const watermark = await (await import("./depofWatermark.server")).getWatermarkSafe(space.id, space.owner_name);
      stage = "comprobar el Backend de Depof";
      // Opcional: con «Conectar Backend de Depof» se añaden depof-backend.mjs y el proxy /api/depof.
      const backendOn = await (await import("./depofBackend.server")).backendConnected(space.id).catch(() => false);
      const prepared = prepareNextJsProject(sourceFiles, authOn ? space.id : null, space.id, envCount > 0, watermark);
      const files = backendOn ? (await import("./depofBackend")).withBackendFiles(prepared, space.id) : prepared;
      // TanStack Start/Router y Next.js propios suelen tener muchos archivos (componentes, rutas, ui…).
      if (files.length > 400) return { error: "El proyecto resultante supera el límite de 400 archivos de publicación." };
      const totalBytes = files.reduce((sum, file) => sum + new TextEncoder().encode(file.content).length, 0);
      if (totalBytes > 8 * 1024 * 1024) return { error: "Los archivos superan el límite de 8 MB." };

      const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();

      stage = "llamar a la función depof-github de Supabase";
      const response = await fetch(`${supabaseUrl}/functions/v1/depof-github`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: serviceKey },
        body: JSON.stringify({
          repoName: data.repoName,
          description: `Web creada en Depof: ${space.name}`,
          private: true,
          files,
        }),
      });
      const responseText = await response.text();
      let result: Record<string, unknown> = {};
      try {
        result = JSON.parse(responseText) as Record<string, unknown>;
      } catch {
        // Conserva el texto original para mostrar respuestas HTTP que no sean JSON.
      }
      if (!response.ok) {
        const detail = typeof result["error"] === "string" ? result["error"] : responseText.slice(0, 1200);
        let supabaseProject = "desconocido";
        try {
          const hostname = new URL(supabaseUrl).hostname;
          supabaseProject = hostname.endsWith(".supabase.co")
            ? hostname.slice(0, -".supabase.co".length)
            : hostname;
        } catch {
          // No expongas la URL de configuración si no se puede interpretar.
        }
        return { error: `Supabase depof-github respondió HTTP ${response.status} (${response.statusText}) en el proyecto ${supabaseProject}. ${detail || "La respuesta llegó vacía."}` };
      }
      return {
        repository: result["repository"] as string,
        url: result["url"] as string,
        filesUploaded: result["files_uploaded"] as number,
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { error: `Error real al ${stage}: ${detail}` };
    }
  });


export const connectGithubRepoToVercel = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repository: z.string().trim().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
    projectName: z.string().trim().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) {
      return { error: "No tienes permiso para conectar este espacio con Vercel." };
    }

    const { getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
    const { serviceKey, supabaseUrl } = getSupabaseServerConfig();

    const response = await fetch(`${supabaseUrl}/functions/v1/vercel-connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({
        action: "create_project",
        repository: data.repository,
        projectName: data.projectName,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `No se pudo conectar Vercel (HTTP ${response.status}).` };
    // Vincula este proyecto de Vercel al espacio: solo sus compilaciones podrán pedir las variables del servidor.
    if (typeof result.projectId === "string" && result.projectId) {
      try { await (await import("./env.server")).allowProject(data.spaceId, result.projectId); } catch { /* sin variables no pasa nada */ }
    }
    return {
      projectName: result.projectName as string,
      projectId: result.projectId as string,
      dashboardUrl: result.dashboardUrl as string,
      note: result.note as string,
      alreadyExists: !!result.alreadyExists,
    };
  });


export const getVercelDeploymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    projectId: z.string().trim().min(1).max(200),
    startedAt: z.number().int().positive(),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) return { error: "No tienes permiso para consultar esta publicación." };
    const { getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
    const { serviceKey, supabaseUrl } = getSupabaseServerConfig();
    const response = await fetch(`${supabaseUrl}/functions/v1/vercel-connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({ action: "deployment_status", projectId: data.projectId, startedAt: data.startedAt }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `No se pudo consultar el despliegue (HTTP ${response.status}).` };
    return { state: result.state as string, url: result.url as string | undefined, errorMessage: result.errorMessage as string | undefined };
  });


export const publishSpaceToNetlify = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    siteName: z.string().trim().min(1).max(63).regex(/^[a-z0-9][a-z0-9-]*$/),
    snapshot: publishSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    const timestamp = new Date().toISOString();
    const baseDiagnostic = {
      service: "Depof / Supabase",
      origin: "src/lib/publish-github.functions.ts",
      action: "deploy",
      endpoint: "Supabase Edge Function: /functions/v1/netlify-deploy",
      method: "POST",
      timestamp,
    };
    try {
      if (!canPublish(data.snapshot, data.spaceId, data.userName)) {
        return {
          error: "No tienes permiso para publicar este espacio.",
          diagnostics: { ...baseDiagnostic, stage: "validar permisos del espacio", httpStatus: 403, originalMessage: "El usuario no es propietario ni miembro aprobado." },
        };
      }
      let sourceFiles = data.snapshot.files
        .filter((file) => !file.is_folder)
        .map((file) => ({ path: file.path, content: inlinePublicAssets(file.content ?? "", data.snapshot.files) }));
      sourceFiles = normalizeHtmlFiles(sourceFiles);
      if (!sourceFiles.some((file) => file.path === "index.html")) {
        return {
          error: "Este espacio necesita un archivo index.html para publicarse en Netlify.",
          diagnostics: { ...baseDiagnostic, stage: "validar archivos del espacio", httpStatus: 400, originalMessage: "No se encontró index.html en el snapshot." },
        };
      }
      const watermark = await (await import("./depofWatermark.server")).getWatermarkSafe(data.spaceId, data.snapshot.space.owner_name);
      const html = withWatermark(buildPreview(sourceFiles, sourceFiles.find((file) => file.path === "index.html"), { spaceId: data.spaceId }), data.spaceId, watermark);
      const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();
      const endpoint = `${supabaseUrl}/functions/v1/netlify-deploy`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: serviceKey },
        body: JSON.stringify({ action: "deploy", siteName: data.siteName, html }),
      });
      const responseText = await response.text();
      let result: Record<string, any> = {};
      try { result = responseText ? JSON.parse(responseText) : {}; } catch { result = {}; }
      if (!response.ok) {
        return {
          error: typeof result["error"] === "string" ? result["error"] : responseText.slice(0, 1200) || `Supabase respondió HTTP ${response.status}.`,
          diagnostics: result["diagnostics"] ?? {
            ...baseDiagnostic,
            stage: "invocar la Edge Function netlify-deploy",
            endpoint,
            httpStatus: response.status,
            statusText: response.statusText,
            originalMessage: responseText.slice(0, 3000) || "La respuesta llegó vacía.",
          },
        };
      }
      return { siteId: result["siteId"] as string, deployId: result["deployId"] as string, url: result["url"] as string };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        error: message,
        diagnostics: { ...baseDiagnostic, stage: "preparar o enviar la solicitud de publicación", httpStatus: null, originalMessage: message },
      };
    }
  });

export const getNetlifyDeploymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    siteId: z.string().trim().min(1).max(200),
    deployId: z.string().trim().min(1).max(200),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    const timestamp = new Date().toISOString();
    const baseDiagnostic = {
      service: "Depof / Supabase",
      origin: "src/lib/publish-github.functions.ts",
      action: "status",
      endpoint: "Supabase Edge Function: /functions/v1/netlify-deploy",
      method: "POST",
      timestamp,
    };
    try {
      if (!canPublish(data.snapshot, data.spaceId, data.userName)) {
        return {
          error: "No tienes permiso para consultar esta publicación.",
          diagnostics: { ...baseDiagnostic, stage: "validar permisos del espacio", httpStatus: 403, originalMessage: "El usuario no es propietario ni miembro aprobado." },
        };
      }
      const { getSupabaseServerConfig } = await import("@/integrations/supabase/client.server");
      const { serviceKey, supabaseUrl } = getSupabaseServerConfig();
      const endpoint = `${supabaseUrl}/functions/v1/netlify-deploy`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: serviceKey },
        body: JSON.stringify({ action: "status", siteId: data.siteId, deployId: data.deployId }),
      });
      const responseText = await response.text();
      let result: Record<string, any> = {};
      try { result = responseText ? JSON.parse(responseText) : {}; } catch { result = {}; }
      if (!response.ok) {
        return {
          error: typeof result["error"] === "string" ? result["error"] : responseText.slice(0, 1200) || `No se pudo consultar Netlify (HTTP ${response.status}).`,
          diagnostics: result["diagnostics"] ?? {
            ...baseDiagnostic,
            stage: "consultar el estado mediante la Edge Function netlify-deploy",
            endpoint,
            httpStatus: response.status,
            statusText: response.statusText,
            originalMessage: responseText.slice(0, 3000) || "La respuesta llegó vacía.",
          },
        };
      }
      return {
        state: result["state"] as string,
        url: result["url"] as string | undefined,
        errorMessage: result["errorMessage"] as string | undefined,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        error: message,
        diagnostics: { ...baseDiagnostic, stage: "preparar o enviar la consulta de estado", httpStatus: null, originalMessage: message },
      };
    }
  });



export const publishSpaceToGithubPages = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(),
    userName: z.string().trim().min(1).max(100),
    repoName: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/),
    snapshot: publishSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) return { error: "No tienes permiso para publicar este espacio." };
    const source = data.snapshot.files.filter((f) => !f.is_folder && !f.path.startsWith(".depof/") && !/(^|\/)\.env(?:\.|$)/i.test(f.path))
      .map((f) => ({ path: f.path.replace(/^\/+/, ""), content: inlinePublicAssets(f.content ?? "", data.snapshot.files) }));
    const normalized = normalizeHtmlFiles(source);
    const entry = normalized.find((f) => f.path === "index.html");
    if (!entry) return { error: "GitHub Pages necesita un archivo index.html en el espacio." };
    const html = buildPreview(normalized, entry, { spaceId: data.spaceId });
    const files = normalized.map((f) => f.path === "index.html" ? { ...f, content: html } : f)
      .filter((f) => f.path && !f.path.split("/").some((part) => part === ".." || part === ".git"));
    if (files.length > 400) return { error: "El espacio supera el límite de 400 archivos." };
    const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();
    const response = await fetch(`${supabaseUrl}/functions/v1/depof-github-pages`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({ repoName: data.repoName, files }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `GitHub Pages respondió HTTP ${response.status}.` };
    return { owner: result.owner as string, repository: result.repository as string, branch: result.branch as string, url: result.url as string, filesUploaded: result.filesUploaded as number };
  });

export const getGithubPagesDeploymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100),
    owner: z.string().trim().min(1).max(100), repo: z.string().trim().min(1).max(100),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) return { error: "No tienes permiso para consultar esta publicación." };
    const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();
    const response = await fetch(`${supabaseUrl}/functions/v1/depof-github-pages`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({ action: "status", owner: data.owner, repo: data.repo }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: result?.error || `No se pudo consultar GitHub Pages (HTTP ${response.status}).` };
    return { status: result.status as string, url: result.url as string };
  });

// Dominio personalizado (gratis) para la web publicada con GitHub Pages.
// El repositorio siempre es el del espacio: depof-<nombre>-<8 primeros del id>.
const pagesRepoOfSpace = (repo: string, spaceId: string) => repo.startsWith("depof-") && repo.endsWith("-" + spaceId.slice(0, 8));

export const githubPagesDomain = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    spaceId: z.string().uuid(), userName: z.string().trim().min(1).max(100),
    owner: z.string().trim().min(1).max(100), repo: z.string().trim().min(1).max(100),
    action: z.enum(["domain", "domain_status", "domain_https"]),
    domain: z.string().trim().max(253).nullable().optional(),
    snapshot: accessSnapshotSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    if (!canPublish(data.snapshot, data.spaceId, data.userName)) return { error: "No tienes permiso para cambiar el dominio de este espacio." };
    if (!pagesRepoOfSpace(data.repo, data.spaceId)) return { error: "Ese repositorio no es de este espacio." };
    const { serviceKey, supabaseUrl } = (await import("@/integrations/supabase/client.server")).getSupabaseServerConfig();
    const response = await fetch(`${supabaseUrl}/functions/v1/depof-github-pages`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: serviceKey },
      body: JSON.stringify({ action: data.action, owner: data.owner, repo: data.repo, domain: data.domain ?? null }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { error: (result?.error as string) || `GitHub Pages respondió HTTP ${response.status}.` };
    return result as { domain?: string | null; status?: string | null; https?: boolean; certificate?: string | null; checked?: boolean; dnsOk?: boolean | null; dnsResolves?: boolean | null; httpsReady?: boolean | null; url?: string; success?: boolean };
  });
