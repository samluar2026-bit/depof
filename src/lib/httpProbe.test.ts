import { describe, expect, it } from "vitest";
import { runProbe } from "./httpProbe.server";

describe("runProbe", () => {
  it("bloquea localhost y redes privadas", async () => {
    for (const url of ["http://localhost/", "http://127.0.0.1/", "http://169.254.169.254/latest/meta-data", "http://10.0.0.1/", "ftp://example.com/"]) {
      const r = await runProbe({ url, method: "GET", headers: [] });
      expect(r.ok).toBe(false);
    }
  });
  it("envía GET y POST reales", async () => {
    const g = await runProbe({ url: "https://example.com/", method: "GET", headers: [] });
    expect(g.ok).toBe(true); expect(g.status).toBe(200); expect(g.body).toContain("Example Domain");
    const p = await runProbe({ url: "https://httpbin.org/post", method: "POST", headers: [["Content-Type", "application/json"], ["X-Prueba", "depof"]], body: '{"a":1}' });
    expect(p.ok).toBe(true); expect(p.status).toBe(200); expect(p.body).toContain('"X-Prueba": "depof"');
  }, 30000);
});
