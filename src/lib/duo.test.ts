import { describe, expect, it } from "vitest";
import { duoBonus, duoBonusForUser, duoOf, isDuo, parseDuo } from "@/lib/depofDuoCore";

describe("Duo de corazón", () => {
  const data = parseDuo(JSON.stringify({ requests: [
    { id: "1", from: "Ana", at: "2026-12-29T00:00:00Z", status: "accepted", edits: [{ at: "x", path: "a.html" }, { at: "y", path: "b.css" }] },
    { id: "2", from: "Luis", at: "2026-12-29T00:00:00Z", status: "pending", edits: [{ at: "x", path: "a.html" }] },
    { id: "3", from: "Eva", at: "2026-12-29T00:00:00Z", status: "declined" },
  ] }));
  it("da 10 DPS al propietario por edición solo de Duos aceptados", () => expect(duoBonus(data)).toBe(20));
  it("da al Duo sus 10 DPS por cada una de sus ediciones aceptadas", () => {
    expect(duoBonusForUser(data, " ana ")).toBe(20);
    expect(duoBonusForUser(data, "Luis")).toBe(0);
  });
  it("reconoce al Duo sin importar mayúsculas", () => { expect(isDuo(data, " ana ")).toBe(true); expect(isDuo(data, "Luis")).toBe(false); });
  it("un rechazo permite volver a pedirlo", () => expect(duoOf(data, "Eva")).toBeUndefined());
  it("tolera archivos rotos", () => expect(parseDuo("{nope").requests).toEqual([]));
});
