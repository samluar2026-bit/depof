import { describe, expect, it } from "vitest";
import { nextServerFiles, nodeAutoProject, routeOfFile, routeStyle, serverOnlyPaths } from "./depofServerApi";
import { aiSdkConfig, aiSdkRuntimeScript } from "./depofAiSdk";
import { buildPreview } from "./preview";
import { usesSolid } from "./previewSolid";

const files = [
  { path: "index.html", content: '<div id="root"></div><script type="module" src="/App.tsx"></script>' },
  { path: "App.tsx", content: "import { useChat } from '@ai-sdk/react';\nimport { label } from './lib/shared';\nexport default function App(){ useChat(); return <p>{label}</p> }" },
  { path: "lib/shared.ts", content: "export const label = 'hola';" },
  { path: "lib/secret.ts", content: "export const KEY = 'sk-server-only';" },
  { path: "api/chat.ts", content: "import { streamText } from 'ai';\nimport { KEY } from '../lib/secret';\nimport { label } from '../lib/shared';\nexport async function POST(req: Request){ return streamText({ system: 'Eres un pirata.', prompt: label + KEY } as any).toUIMessageStreamResponse(); }" },
  { path: "api/old.js", content: "export default function handler(req, res){ res.json({ ok: true }) }" },
];

describe("rutas de servidor", () => {
  it("detecta rutas y estilos", () => {
    expect(routeOfFile("api/chat.ts")).toBe("/api/chat");
    expect(routeOfFile("api/users/index.ts")).toBe("/api/users");
    expect(routeOfFile("app/api/users/[id]/route.ts")).toBe("/api/users/[id]");
    expect(routeOfFile("api/_helper.ts")).toBeNull();
    expect(routeStyle("export async function POST(req){}")).toEqual({ kind: "methods", methods: ["POST"] });
    expect(routeStyle("export default function handler(req, res){}")).toEqual({ kind: "node" });
    expect(routeStyle("export default async (req: Request) => new Response('x')")).toEqual({ kind: "web" });
  });

  it("el código del servidor no llega al navegador, lo compartido sí", () => {
    const hidden = serverOnlyPaths(files);
    expect([...hidden].sort()).toEqual(["api/chat.ts", "api/old.js", "lib/secret.ts"]);
    const html = buildPreview(files, files[0]);
    expect(html).not.toContain("sk-server-only");
    expect(html).toContain("export const label");
    expect(html).toContain('data-depof="ai-sdk"');
  });

  it("Vercel: rutas Next.js reales con sus paquetes", () => {
    const out = nextServerFiles(files);
    const paths = out.files.map((f) => f.path).sort();
    expect(paths).toContain("app/api/chat/route.ts");
    expect(paths).toContain("pages/api/old.ts");
    expect(paths).toContain("depof-server/lib/secret.ts");
    expect(out.packages).toMatchObject({ ai: "latest", zod: "^4.1.8" });
  });

  it("Node: package.json y servidor generados", () => {
    const out = nodeAutoProject(files, { "index.html": "<p>web</p>" });
    const pkg = JSON.parse(out.find((f) => f.path === "package.json")!.content);
    expect(pkg.scripts.start).toBe("tsx depof-server.mjs");
    expect(out.some((f) => f.path === "depof-site/index.html")).toBe(true);
  });

  it("AI SDK: system de la ruta y protocolo", () => {
    const cfg = aiSdkConfig(files);
    expect(cfg.systems["/api/chat"]).toBe("Eres un pirata.");
    expect(cfg.legacy).toBe(false);
    expect(aiSdkConfig([...files, { path: "package.json", content: '{"dependencies":{"ai":"^4.3.0"}}' }]).legacy).toBe(true);
    expect(aiSdkRuntimeScript([{ path: "a.html", content: "<p></p>" }])).toBe("");
  });

  it("Solid.js se detecta por sus imports", () => {
    expect(usesSolid([{ path: "App.tsx", content: "import { createSignal } from 'solid-js';" }])).toBe(true);
    expect(usesSolid([{ path: "App.tsx", content: "import { useState } from 'react';" }])).toBe(false);
  });
});
