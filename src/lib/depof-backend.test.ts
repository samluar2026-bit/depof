import { describe, expect, it } from "vitest";
import { withBackendFiles, BACKEND_HELPER_PATH, BACKEND_KEY_RE, newBackendKey, BROWSER_ACTIONS } from "./depofBackend";

const pkg = { path: "package.json", content: JSON.stringify({ dependencies: { next: "15.3.0" } }) };

describe("Backend de Depof", () => {
  it("añade el SDK y el proxy en App Router sin pisar archivos", () => {
    const out = withBackendFiles([pkg, { path: "app/page.tsx", content: "" }], "abc");
    expect(out.map((f) => f.path)).toEqual(["package.json", "app/page.tsx", BACKEND_HELPER_PATH, "app/api/depof/route.js"]);
    expect(out.find((f) => f.path === "app/api/depof/route.js")!.content).toContain("../../../depof-backend.mjs");
    const mine = withBackendFiles([pkg, { path: "app/page.tsx", content: "" }, { path: "app/api/depof/route.ts", content: "mío" }, { path: BACKEND_HELPER_PATH, content: "mío" }], "abc");
    expect(mine.filter((f) => f.content === "mío")).toHaveLength(2);
    expect(mine).toHaveLength(4);
  });
  it("usa pages/api en Pages Router y solo el SDK fuera de Next.js", () => {
    const pages = withBackendFiles([pkg, { path: "src/pages/index.tsx", content: "" }], "abc");
    expect(pages.find((f) => f.path === "src/pages/api/depof.js")!.content).toContain("../../../depof-backend.mjs");
    expect(withBackendFiles([{ path: "index.html", content: "" }], "abc").map((f) => f.path)).toEqual(["index.html", BACKEND_HELPER_PATH]);
  });
  it("genera claves válidas y no deja usar KV desde el navegador", () => {
    expect(BACKEND_KEY_RE.test(newBackendKey())).toBe(true);
    expect(BROWSER_ACTIONS.some((a) => a.startsWith("kv."))).toBe(false);
  });
});
