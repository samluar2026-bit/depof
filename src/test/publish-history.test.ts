import { describe, it, expect, vi, beforeEach } from "vitest";

type Row = { id: string; space_id: string; path: string; is_folder: boolean; content: string; version_initialized?: boolean };
const db: { files: Row[]; n: number } = { files: [], n: 0 };

function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let op: "select" | "delete" | "update" = "select";
  let patch: Partial<Row> = {};
  let range: [number, number] | null = null;
  const run = () => {
    const rows = db.files.filter((r) => filters.every((f) => f(r)));
    if (op === "delete") { db.files = db.files.filter((r) => !rows.includes(r)); return { data: null, error: null }; }
    if (op === "update") { rows.forEach((r) => Object.assign(r, patch)); return { data: null, error: null }; }
    const sorted = [...rows].sort((a, b) => a.path.localeCompare(b.path));
    return { data: range ? sorted.slice(range[0], range[1] + 1) : sorted, error: null };
  };
  const b: any = {
    select: () => b, order: () => b,
    eq: (k: keyof Row, v: unknown) => { filters.push((r) => r[k] === v); return b; },
    in: (k: keyof Row, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return b; },
    not: (k: keyof Row, _op: string, pat: string) => { const p = pat.replace(/%$/, ""); filters.push((r) => !String(r[k]).startsWith(p)); return b; },
    range: (a: number, z: number) => { range = [a, z]; return b; },
    delete: () => { op = "delete"; return b; },
    update: (p: Partial<Row>) => { op = "update"; patch = p; return b; },
    insert: (rows: Partial<Row> | Partial<Row>[]) => { for (const r of ([] as Partial<Row>[]).concat(rows)) db.files.push({ content: "", ...r, id: `f${++db.n}` } as Row); return Promise.resolve({ error: null }); },
    maybeSingle: () => { const { data } = run(); return Promise.resolve({ data: (data as Row[])[0] ?? null, error: null }); },
    then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
  };
  void table; return b;
}
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => query(t),
    rpc: (_n: string, a: { p_file_id: string; p_content: string }) => { const r = db.files.find((f) => f.id === a.p_file_id)!; r.content = a.p_content; return Promise.resolve({ error: null }); },
  },
}));

import { buildPublishRestoreOperations, listPublishHistory, savePublishSnapshot } from "@/lib/publishHistory";
const S = "space-1";
const add = (path: string, content = "", is_folder = false) => db.files.push({ id: `f${++db.n}`, space_id: S, path, content, is_folder });
const web = () => db.files.filter((f) => f.space_id === S && !f.path.startsWith(".depof")).map((f) => `${f.path}=${f.content}`).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

describe("historial de publicaciones", () => {
  beforeEach(() => { db.files = []; db.n = 0; });

  it("guarda, lista y restaura una publicación", async () => {
    add("index.html", "<h1>v1</h1>"); add("css", "", true); add("css/a.css", "a{}");
    const first = await savePublishSnapshot(S, "mi-web", "sammy");
    expect(first?.files).toBe(2);
    // Cambios después de publicar
    db.files.find((f) => f.path === "index.html")!.content = "<h1>v2</h1>";
    db.files = db.files.filter((f) => f.path !== "css/a.css");
    add("nuevo.js", "x");
    await savePublishSnapshot(S, "mi-web", "sammy");
    expect((await listPublishHistory(S)).length).toBe(2);

    await savePublishSnapshot(S, "mi-web", "sammy (antes de restaurar)", Infinity, "backup");
    const operations = await buildPublishRestoreOperations(S, first!);
    expect(operations).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "update", path: "index.html", content: "<h1>v1</h1>" }),
      expect.objectContaining({ action: "create", path: "css/a.css", content: "a{}" }),
      expect.objectContaining({ action: "delete", path: "nuevo.js" }),
    ]));
    for (const op of operations) {
      if (op.action === "delete") db.files = db.files.filter((file) => file.space_id !== S || !(file.path === op.path || file.path.startsWith(op.path + "/")));
      else if (op.action === "update") { const file = db.files.find((item) => item.space_id === S && item.path === op.path)!; file.content = op.content ?? ""; }
      else db.files.push({ id: `f${++db.n}`, space_id: S, path: op.path, is_folder: !!op.is_folder, content: op.content ?? "" });
    }
    expect(web()).toEqual(["css=", "css/a.css=a{}", "index.html=<h1>v1</h1>"].sort());
    const list = await listPublishHistory(S);
    expect(list.length).toBe(3);
    const first = list[0];
    expect(first).toBeDefined();
    if (!first) throw new Error("No se encontró la copia de seguridad.");
    expect(first.kind).toBe("backup");
    const undo = await buildPublishRestoreOperations(S, first);
    for (const op of undo) {
      if (op.action === "delete") db.files = db.files.filter((file) => file.space_id !== S || !(file.path === op.path || file.path.startsWith(op.path + "/")));
      else if (op.action === "update") { const file = db.files.find((item) => item.space_id === S && item.path === op.path)!; file.content = op.content ?? ""; }
      else db.files.push({ id: `f${++db.n}`, space_id: S, path: op.path, is_folder: !!op.is_folder, content: op.content ?? "" });
    }
    expect(web()).toEqual(["css=", "index.html=<h1>v2</h1>", "nuevo.js=x"].sort());
  });

  it("solo guarda las 10 últimas y no guarda si no cabe", async () => {
    add("index.html", "hola");
    for (let i = 0; i < 12; i++) await savePublishSnapshot(S, "w", "u");
    expect((await listPublishHistory(S)).length).toBe(10);
    expect(db.files.filter((f) => f.path.startsWith(".depof/publicaciones/") && !f.is_folder).length).toBe(10);
    expect(await savePublishSnapshot(S, "w", "u", 5)).toBeNull();
  });
});
