import { describe, expect, it } from "vitest";
import { MAX_PETICIONES, MAX_TOKENS, buildTokenizersJs, buildTransformersJs, normalizeConfig, planImport, readConfig } from "./index";

describe("Entrenar modelo", () => {
  const cfg = normalizeConfig({ nombre: "Luna", maxTokens: 5_000_000, maxPeticiones: 200_000, mantenerTareas: true, ejemplos: [{ pregunta: "Hola", respuesta: "¡Hola! </script>" }] });
  it("respeta los límites 900000 / 99008", () => {
    expect(cfg.maxTokens).toBe(MAX_TOKENS);
    expect(cfg.maxPeticiones).toBe(MAX_PETICIONES);
  });
  it("genera archivos y relee la configuración", () => {
    const t = buildTransformersJs(cfg);
    expect(t).toMatch(/^import .*from "\.\/tokenizers\.js";$/m);
    expect(t).not.toContain("</script>");
    expect(readConfig(t)?.nombre).toBe("Luna");
    expect(readConfig(t)?.ejemplos[0]?.respuesta).toBe("¡Hola! </script>");
    expect(buildTokenizersJs(cfg)).toContain(`"maxTokens": ${MAX_TOKENS}`);
  });
  it("importa en index.html, en el entry de React o crea index.html", () => {
    const html = planImport([{ path: "index.html", content: "<html><body><h1>x</h1></body></html>" }]);
    expect("content" in html && html.content).toContain('<script type="module" src="transformers.js"></script>\n</body>');
    const react = planImport([{ path: "index.html", content: '<script type="module" src="/src/main.tsx"></script>' }, { path: "src/main.tsx", content: "import React from 'react';" }]);
    expect("path" in react && react.path).toBe("src/main.tsx");
    expect("content" in react && react.content.startsWith('import "../transformers.js";')).toBe(true);
    const again = planImport([{ path: "src/main.tsx", content: 'import "../transformers.js";' }]);
    expect("how" in again && again.how).toBe("ya estaba importado");
    const empty = planImport([]);
    expect("created" in empty && empty.created).toBe(true);
  });
});
