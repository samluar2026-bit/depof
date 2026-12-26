import { describe, expect, it } from "vitest";
import { dpsForScore, earnedDps, rankSpaces, scoreFiles } from "@/lib/depofRank";

const goodHtml = `<!doctype html><html><head><title>Cafetería Luna</title><meta name="description" content="La mejor cafetería del barrio con pan recién hecho"><meta name="viewport" content="width=device-width"><style>${"body{color:#111;background:#fafafa;margin:0;padding:20px}".repeat(30)}@media (max-width:600px){body{padding:8px}}</style></head>
<body><header><nav>Inicio</nav></header><main><section><h1>Cafetería Luna</h1><p>${"Café de especialidad y pan artesanal cada mañana. ".repeat(20)}</p><img src="a.jpg" alt="Taza de café"></section></main><footer>Luna</footer>
<script>${"document.querySelector('h1').addEventListener('click',()=>alert('hola'));".repeat(10)}</script></body></html>`;

describe("ranking de Depof", () => {
  it("un espacio recién creado no es una web buena", () => {
    const { score } = scoreFiles([{ path: "index.html", is_folder: false, content: "<h1>Hola desde x</h1>\n<p>Edita este archivo.</p>" }, { path: "readme.md", is_folder: false, content: "# Guías" }, { path: "save", is_folder: true, content: "" }], false);
    expect(score).toBeLessThan(50);
    expect(dpsForScore(score)).toBe(0);
  });
  it("una web completa y publicada saca nota alta y da DPS", () => {
    const { score } = scoreFiles([{ path: "index.html", is_folder: false, content: goodHtml }, { path: "style.css", is_folder: false, content: "a{color:red}" }], true);
    expect(score).toBeGreaterThanOrEqual(90);
    expect(dpsForScore(score)).toBeGreaterThanOrEqual(45);
  });
  it("reconoce las mejoras y actualizaciones de una web publicada con un máximo de 5 puntos", () => {
    const initial = scoreFiles([{ path: "index.html", is_folder: false, content: goodHtml }], true, 1);
    const updated = scoreFiles([{ path: "index.html", is_folder: false, content: goodHtml }], true, 32);
    const tooManyUpdates = scoreFiles([{ path: "index.html", is_folder: false, content: goodHtml }], true, 1000);
    const updateCheck = updated.checks.find((check) => check.id === "actualizaciones");
    expect(updated.score - initial.score).toBe(5);
    expect(updateCheck).toMatchObject({ points: 5, max: 5 });
    expect(tooManyUpdates.score).toBe(updated.score);
    expect(scoreFiles([{ path: "index.html", is_folder: false, content: goodHtml }], false, 32).checks.find((check) => check.id === "actualizaciones")?.points).toBe(0);
    expect(scoreFiles([{ path: "index.html", is_folder: false, content: "<h1>Hola</h1>" }], true, 32).checks.find((check) => check.id === "actualizaciones")?.points).toBe(0);
  });
  it("ordena el TOP y suma DPS por dueño", () => {
    const spaces = [
      { id: "a", name: "simple", owner_name: "Ana", domain: null, created_at: "2026-01-01" },
      { id: "b", name: "luna", owner_name: "Leo", domain: "luna", created_at: "2026-01-02" },
    ];
    const files = [
      { space_id: "a", path: "index.html", is_folder: false, content: "<p>hola</p>" },
      { space_id: "b", path: "index.html", is_folder: false, content: goodHtml },
      { space_id: "b", path: ".depof/plan.json", is_folder: false, content: "{}" },
    ];
    const r = rankSpaces(spaces, files);
    expect(r[0]!.id).toBe("b");
    expect(r[0]!.rank).toBe(1);
    expect(earnedDps(r, "leo")).toBe(r[0]!.dps);
    expect(earnedDps(r, "Ana")).toBe(0);
  });
});
