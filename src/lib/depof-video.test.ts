import { describe, expect, it } from "vitest";
import { buildVideoHtml, fallbackStoryboard, findVideoSetup, listVideos, normalizeStoryboard, parseAiJson, parseVideoHtml, rulesMarkdown, slugName, videoEngine } from "./depofVideo";

const files = [
  { path: "Estilos", is_folder: true, content: "" }, { path: "Estilos/a.css", is_folder: false, content: "body{color:#ffffff;background:#101820} .x{color:#4ade80}" },
  { path: "reel", is_folder: true, content: "" }, { path: "reel/guion.md", is_folder: false, content: "# Bienvenidos\n- Mi tienda nueva\n- Ofertas hoy" },
  { path: "depofai.md", is_folder: false, content: "Usa colores oscuros." },
];

describe("Generar Un vídeo", () => {
  it("encuentra Estilos, Reel y DepofAI.md sin importar mayúsculas", () => {
    const s = findVideoSetup(files);
    expect(s.ready).toBe(true); expect(s.reel).toBe("reel"); expect(s.md).toBe("depofai.md"); expect(s.reelFiles).toHaveLength(1);
    expect(findVideoSetup(files.slice(0, 2)).ready).toBe(false);
  });
  it("limpia el guion de la IA", () => {
    const sb = normalizeStoryboard(parseAiJson('```json\n{"title":"Hola Ñandú","palette":{"bg1":"rojo"},"scenes":[{"heading":"A","duration":99,"anim":"nope"}]}\n```'), { device: "celular", hints: ["#101820"] });
    expect(sb.palette.bg1).toBe("#101820"); expect(sb.scenes.length).toBeGreaterThanOrEqual(2); expect(sb.scenes[0]!.duration).toBe(8);
    expect(slugName("Hola Ñandú!")).toBe("hola-nandu");
  });
  it("guion de respaldo con los títulos de Reel", () => {
    const sb = fallbackStoryboard(findVideoSetup(files).reelFiles, "pc", [], "Tienda");
    expect(sb.scenes.map((x) => x.heading)).toContain("Bienvenidos");
  });
  it("el vídeo guardado es código que se vuelve a leer", () => {
    const sb = normalizeStoryboard({ title: "</script><b>x", scenes: [{ heading: "Uno" }, { heading: "Dos" }] }, { device: "tablet" });
    const html = buildVideoHtml(sb);
    expect(parseVideoHtml(html)?.title).toBe("</script><b>x");
    expect(listVideos([{ path: "Depof Vídeo/a.html", is_folder: false, content: html }])).toHaveLength(1);
    expect(rulesMarkdown("Mis reglas", sb, "DepofAI.md")).toMatch(/^Mis reglas[\s\S]*Reglas que usó Depof AI/);
  });
  it("el motor calcula duración y subtítulos", () => {
    const e = videoEngine();
    expect(e.total({ scenes: [{ duration: 2 }, { duration: 3 }] } as never)).toBe(5);
    expect(e.chunks({ heading: "", text: "", narration: "uno dos tres cuatro cinco", emoji: "", duration: 4, anim: "zoom" })).toHaveLength(2);
  });
});
