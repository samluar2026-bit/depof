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

  it("modo estándar si la web declara <!doctype html>", () => {
    const html = buildPreview([{ path: "index.html", content: "<!doctype html><html><body><p>hola</p></body></html>" }], undefined);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html.match(/<!doctype/gi)?.length).toBe(1);
  });
});
