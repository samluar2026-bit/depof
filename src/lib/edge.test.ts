import { describe, expect, it } from "vitest";
import { checkEdgeCode, maskSecret } from "./edge.functions";
describe("edge", () => {
  it("muestra solo un poco del secreto", () => {
    expect(maskSecret("supersecreto123")).toBe("sup••••••••");
    expect(maskSecret("sk_live_abcdefghijklmnop")).toBe("sk_l••••••••");
    expect(maskSecret("abc")).toBe("••••••••");
  });
  it("valida el código", () => {
    expect(checkEdgeCode("export default async () => 1")).toBeNull();
    expect(checkEdgeCode("import x from 'y'\nexport default () => 1")).toMatch(/import/);
    expect(checkEdgeCode("const a = 1")).toMatch(/export default/);
  });
});
