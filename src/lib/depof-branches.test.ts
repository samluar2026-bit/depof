import { describe, expect, it } from "vitest";
import { branchSpeed, cleanBranchName, mergeOps, overlayBranch, readBranches, type Branch } from "./depofBranches";

const main = [
  { id: "1", path: "index.html", is_folder: false, content: "<h1>main</h1>" },
  { id: "2", path: "css", is_folder: true, content: "" },
  { id: "3", path: "css/a.css", is_folder: false, content: "a{}" },
];
const branch = (ops: Branch["ops"]): Branch => ({ id: "b1", name: "prueba", author: "ana", createdAt: "2027-01-01T00:00:00Z", updatedAt: "2027-01-01T00:00:00Z", ops });

describe("ramas de Depof", () => {
  it("main no cambia: la rama solo se ve encima", () => {
    const view = overlayBranch(main, branch([{ action: "update", path: "index.html", content: "<h1>rama</h1>" }, { action: "create", path: "nuevo.js", content: "1" }]));
    expect(view.find((f) => f.path === "index.html")?.content).toBe("<h1>rama</h1>");
    expect(view.some((f) => f.path === "nuevo.js")).toBe(true);
    expect(main[0]!.content).toBe("<h1>main</h1>");
  });
  it("borrar una carpeta en la rama oculta lo de dentro", () => {
    const view = overlayBranch(main, branch([{ action: "delete", path: "css" }]));
    expect(view.map((f) => f.path)).toEqual(["index.html"]);
  });
  it("une operaciones como Publish Changes", () => {
    const ops = mergeOps([{ action: "create", path: "x.js", content: "1" }], [{ action: "update", path: "x.js", content: "2" }], () => false);
    expect(ops).toEqual([{ action: "create", path: "x.js", content: "2" }]);
    expect(mergeOps(ops, [{ action: "delete", path: "x.js" }], () => false)).toEqual([]);
  });
  it("lee ramas de .depof/ramas y limpia nombres", () => {
    const rows = [{ id: "r", path: ".depof/ramas/b1.json", is_folder: false, content: JSON.stringify(branch([])) }, { id: "z", path: ".depof/ramas/mal.json", is_folder: false, content: "{" }];
    expect(readBranches(rows).map((b) => b.name)).toEqual(["prueba"]);
    expect(cleanBranchName("  mi rama nueva!! ")).toBe("mi-rama-nueva");
  });
  it("velocidad del icono según actividad", () => {
    const now = Date.parse("2027-01-02T00:00:00Z");
    expect(branchSpeed("2027-01-01T23:55:00Z", now)).toBe("rapido");
    expect(branchSpeed("2027-01-01T00:00:00Z", now)).toBe("natural");
    expect(branchSpeed("2026-12-01T00:00:00Z", now)).toBe("lento");
  });
});
