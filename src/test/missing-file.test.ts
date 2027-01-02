import { describe, expect, it } from "vitest";
import { staticChecks } from "@/components/DepofInspectorDialog";
import { localFilesRuntimeScript } from "@/lib/preview";

const game = `<script>\nfetch("styles.md").then(r => r.text());\n</script>`;

describe("falta el archivo", () => {
  it("dice «Falta el archivo» con el código que lo pide", () => {
    const issues = staticChecks([{ path: "index.html", content: game }]);
    const miss = issues.find((i) => i.kind === "Falta el archivo");
    expect(miss?.message).toContain("Falta el archivo «styles.md» y su código");
    expect(miss?.file).toBe("index.html");
    expect(miss?.line).toBe(2);
    expect(miss?.code).toContain('fetch("styles.md")');
  });
  it("no avisa si el archivo existe", () => {
    const issues = staticChecks([{ path: "index.html", content: game }, { path: "styles.md", content: "# reglas" }]);
    expect(issues.some((i) => i.kind === "Falta el archivo")).toBe(false);
  });
  it("la vista previa sirve el archivo o responde 404 claro", async () => {
    const js = localFilesRuntimeScript([{ path: "index.html", content: game }, { path: "styles.md", content: "# reglas" }]).replace(/^<script>|<\/script>$/g, "");
    const w: any = { fetch: async () => { throw new Error("red"); }, dispatchEvent: () => true };
    new Function("window", "Response", "CustomEvent", "console", js)(w, Response, class { constructor(public type: string, public init: unknown) {} }, { warn: () => {} });
    expect(await (await w.fetch("styles.md")).text()).toBe("# reglas");
    expect(await (await w.fetch("./styles.md")).text()).toBe("# reglas");
    const r = await w.fetch("otro.md");
    expect(r.status).toBe(404);
  });
});
