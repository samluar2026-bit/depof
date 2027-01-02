import { describe, expect, it } from "vitest";
import { parseDesigner } from "@/lib/designer";

describe("Advanced Designer selector parsing", () => {
  it("conserva selectores generados con combinadores hijo", () => {
    const selector = "html > body > div:nth-of-type(1)";
    const parsed = parseDesigner(JSON.stringify({
      rules: { [selector]: { pc: { color: "red" } } },
      keyframes: {},
    }));
    expect(parsed.rules[selector]?.pc?.["color"]).toBe("red");
  });

  it("conserva selectores por ID, clase y descendientes", () => {
    const selectors = ["#hero", ".card", "main .card"];
    const parsed = parseDesigner(JSON.stringify({
      rules: Object.fromEntries(selectors.map((selector) => [selector, { pc: { color: "blue" } }])),
      keyframes: {},
    }));
    for (const selector of selectors) expect(parsed.rules[selector]?.pc?.["color"]).toBe("blue");
  });

  it("rechaza selectores con llaves o punto y coma", () => {
    const parsed = parseDesigner(JSON.stringify({
      rules: { "body { color:red }": { pc: { color: "red" } }, "body;div": { pc: { color: "blue" } } },
      keyframes: {},
    }));
    expect(Object.keys(parsed.rules)).toHaveLength(0);
  });
});
