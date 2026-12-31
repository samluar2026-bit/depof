import { describe, expect, it } from "vitest";
import { MORE_FILE, moreLibraryTags, morePage, templateIndex } from "./previewMore";
import { buildPreview } from "./preview";

describe("más tecnologías en la vista previa", () => {
  it("carga sola cada librería que el código usa", () => {
    const tags = moreLibraryTags('<sl-button></sl-button><ion-button></ion-button><script>$(function(){}); new Chart(c, {}); L.map("m");</script>');
    expect(tags).toContain("shoelace-autoloader.js");
    expect(tags).toContain("ionic.esm.js");
    expect(tags).toContain("jquery.min.js");
    expect(tags).toContain("chart.umd.min.js");
    expect(tags).toContain("leaflet.css");
  });

  it("no duplica una librería que la web ya carga", () => {
    expect(moreLibraryTags('<script src="https://code.jquery.com/jquery-3.7.1.min.js"></script><script>$(function(){})</script>')).toBe("");
    expect(moreLibraryTags("<p>sin librerías</p>")).toBe("");
  });

  it("plantillas, documentos y lenguajes por extensión", () => {
    for (const p of ["a.hbs", "a.ejs", "a.njk", "a.liquid", "a.mdx", "a.adoc", "g.dot", "d.mmd", "main.R", "m.wat", "a.scm"]) expect(MORE_FILE.test(p)).toBe(true);
    const files = [{ path: "index.hbs", content: "Hola {{name}}" }, { path: "data.json", content: '{"name":"Depof"}' }];
    const page = morePage("index.hbs", "Hola {{name}}", files, "")!;
    expect(page).toContain("handlebars.min.js");
    expect(page).toContain('"name":"Depof"');
    expect(templateIndex(files)?.path).toBe("index.hbs");
    expect(templateIndex([...files, { path: "index.html", content: "" }])).toBeUndefined();
  });

  it("sin index.html, index.ejs es la página principal", () => {
    const files = [{ path: "index.ejs", content: "<h1><%= 1 + 1 %></h1>" }];
    expect(buildPreview(files, undefined)).toContain("ejs.min.js");
  });

  it("carga sola las librerías para apps y webs", () => {
    const code = "<script>_.debounce(f, 200); new Fuse(list, {}); new Tabulator('#t', {}); new FullCalendar.Calendar(el, {}); flatpickr('#d'); new Quill('#e'); IMask(el, {}); html2canvas(document.body); new window.jspdf.jsPDF(); XLSX.utils.book_new(); GLightbox(); kaplay(); new maplibregl.Map({}); cytoscape({}); luxon.DateTime.now(); new Zdog.Illustration({}); rough.canvas(c); ScrollReveal().reveal('.x'); new countUp.CountUp('n', 9); new gridjs.Grid({}); new Choices('#s');</script><div data-tilt></div>";
    const tags = moreLibraryTags(code);
    for (const file of ["lodash.min.js", "fuse.min.js", "tabulator.min.js", "fullcalendar@", "flatpickr.min.js", "quill.js", "imask.min.js", "html2canvas.min.js", "jspdf.umd.min.js", "xlsx.full.min.js", "glightbox.min.js", "kaplay.js", "maplibre-gl.js", "cytoscape.min.js", "luxon.min.js", "zdog.dist.min.js", "rough.js", "scrollreveal.min.js", "countUp.umd.js", "gridjs.umd.js", "choices.min.js", "vanilla-tilt.min.js"]) expect(tags).toContain(file);
    expect(moreLibraryTags('<script src="https://cdn.jsdelivr.net/npm/quill@2/dist/quill.js"></script><script>new Quill("#e")</script>')).toBe("");
  });

  it("Twig y ClojureScript se ejecutan por extensión", () => {
    expect(MORE_FILE.test("index.twig")).toBe(true);
    expect(MORE_FILE.test("app.cljs")).toBe(true);
    const files = [{ path: "index.twig", content: "Hola {{ name }}" }, { path: "data.json", content: '{"name":"Depof"}' }];
    const twig = morePage("index.twig", "Hola {{ name }}", files, "")!;
    expect(twig).toContain("twig.min.js");
    expect(twig).toContain('"name":"Depof"');
    expect(templateIndex(files)?.path).toBe("index.twig");
    const cljs = morePage("app.cljs", '(println "hola")', [], "")!;
    expect(cljs).toContain("scittle.js");
    expect(cljs).toContain('application/x-scittle');
  });

  it("modo estándar si la web declara <!doctype html>", () => {
    const html = buildPreview([{ path: "index.html", content: "<!doctype html><html><body><p>hola</p></body></html>" }], undefined);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html.match(/<!doctype/gi)?.length).toBe(1);
  });
});
