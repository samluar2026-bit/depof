// Verifica un token OIDC de Vercel (RS256) con las claves públicas de oidc.vercel.com.
type Jwk = JsonWebKey & { kid?: string };
export type VercelClaims = { iss: string; aud?: string; sub?: string; exp: number; nbf?: number; owner?: string; owner_id?: string; project?: string; project_id?: string; environment?: string };

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const jwksCache = new Map<string, { at: number; keys: Jwk[] }>();

async function keysFor(iss: string): Promise<Jwk[]> {
  const hit = jwksCache.get(iss);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.keys;
  const conf = await fetch(`${iss}/.well-known/openid-configuration`).then((r) => r.ok ? r.json() : null).catch(() => null);
  const uri = typeof conf?.jwks_uri === "string" ? conf.jwks_uri : `${iss}/.well-known/jwks`;
  if (new URL(uri).hostname !== "oidc.vercel.com") throw new Error("jwks fuera de oidc.vercel.com");
  const jwks = await fetch(uri).then((r) => r.json());
  const keys = Array.isArray(jwks?.keys) ? jwks.keys as Jwk[] : [];
  jwksCache.set(iss, { at: Date.now(), keys });
  return keys;
}

export async function verifyVercelOidc(token: string): Promise<VercelClaims> {
  const [h, p, sig, extra] = token.split(".");
  if (!h || !p || !sig || extra !== undefined) throw new Error("Token con formato inválido");
  const parts = [h, p, sig] as const;
  const header = JSON.parse(new TextDecoder().decode(b64(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64(parts[1]))) as VercelClaims;
  if (header.alg !== "RS256") throw new Error("Algoritmo no admitido");
  if (typeof claims.iss !== "string" || !/^https:\/\/oidc\.vercel\.com(\/[A-Za-z0-9_-]+)?$/.test(claims.iss)) throw new Error("El token no es de Vercel");
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp < now - 30) throw new Error("Token caducado");
  if (typeof claims.nbf === "number" && claims.nbf > now + 60) throw new Error("Token aún no válido");
  const keys = await keysFor(claims.iss);
  const jwk = keys.find((k) => k.kid === header.kid) ?? (keys.length === 1 ? keys[0] : undefined);
  if (!jwk) throw new Error("Clave de firma desconocida");
  const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n ?? "", e: jwk.e ?? "", alg: "RS256", ext: true } as JsonWebKey, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error("Firma inválida");
  return claims;
}
