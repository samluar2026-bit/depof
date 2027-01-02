import { describe, expect, it, vi, afterEach } from "vitest";
import { envLine, envNameError, envScript, withEnvBuild } from "@/lib/depofEnv";
import { verifyVercelOidc } from "@/lib/vercelOidc.server";

const b64u = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");

async function makeToken(claims: Record<string, unknown>) {
  const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
  const head = b64u(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "k1" })));
  const body = b64u(new TextEncoder().encode(JSON.stringify(claims)));
  const sig = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${head}.${body}`)));
  return { token: `${head}.${body}.${sig}`, jwk };
}

afterEach(() => vi.unstubAllGlobals());

describe("depof env", () => {
  it("valida nombres", () => {
    expect(envNameError("DEPOF_GATEWAY_KEY")).toBeNull();
    expect(envNameError("mi-clave")).not.toBeNull();
    expect(envNameError("VERCEL_TOKEN")).not.toBeNull();
  });
  it("añade el script al build sin perder el anterior", () => {
    expect(withEnvBuild({ scripts: { build: "next build" } })["scripts"].build).toBe("node depof-env.mjs && next build");
    expect(withEnvBuild({})["scripts"].build).toBe("node depof-env.mjs && next build");
    const once = withEnvBuild({ scripts: { build: "next build" } });
    expect(withEnvBuild(once)["scripts"].build).toBe(once["scripts"].build);
  });
  it("el script no contiene valores y es JS válido", () => {
    const js = envScript("11111111-1111-1111-1111-111111111111");
    expect(js).toContain("VERCEL_OIDC_TOKEN");
    expect(js).not.toMatch(/dgw_|sk_/);
    expect(envLine("A", "x$y")).toBe("A=`x\\$y`");
  });
  it("acepta un token firmado y rechaza uno alterado o de otro emisor", async () => {
    const now = Math.floor(Date.now() / 1000);
    const { token, jwk } = await makeToken({ iss: "https://oidc.vercel.com/depof", exp: now + 600, project_id: "prj_ok" });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes("openid-configuration") ? { jwks_uri: "https://oidc.vercel.com/depof/.well-known/jwks" } : { keys: [jwk] }))));
    expect((await verifyVercelOidc(token)).project_id).toBe("prj_ok");
    const [h, , s] = token.split(".");
    const fake = b64u(new TextEncoder().encode(JSON.stringify({ iss: "https://oidc.vercel.com/depof", exp: now + 600, project_id: "prj_otro" })));
    await expect(verifyVercelOidc(`${h}.${fake}.${s}`)).rejects.toThrow(/Firma/);
    const evil = await makeToken({ iss: "https://evil.example.com", exp: now + 600, project_id: "prj_ok" });
    await expect(verifyVercelOidc(evil.token)).rejects.toThrow(/Vercel/);
    const old = await makeToken({ iss: "https://oidc.vercel.com/depof", exp: now - 3600, project_id: "prj_ok" });
    await expect(verifyVercelOidc(old.token)).rejects.toThrow(/caducado/);
  });
});
