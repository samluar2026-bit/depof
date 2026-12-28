// Comprueba que una URL apunta a internet público (no localhost, red privada ni metadatos de la nube).
// SOLO servidor.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export function isPublicIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return false;
  const [a, b, c] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

export function isPublicIpv6(address: string): boolean {
  const n = address.toLowerCase().split("%")[0] ?? "";
  const first = Number.parseInt(n.split(":")[0] ?? "", 16);
  if (!Number.isInteger(first) || first < 0x2000 || first > 0x3fff) return false;
  return !(n.startsWith("2001:db8:") || n.startsWith("2001:0:") || n.startsWith("2001:2:") || n.startsWith("2001:10:") || n.startsWith("2002:"));
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("La URL no es válida."); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Solo se permiten URLs http:// y https://.");
  if (url.username || url.password) throw new Error("No pongas usuario o contraseña dentro de la URL; usa un encabezado Authorization.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("Solo se permiten los puertos web 80 y 443.");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Esa dirección no es pública.");
  const v = isIP(host);
  if (v === 4) { if (!isPublicIpv4(host)) throw new Error("No se permiten IP privadas o reservadas."); }
  else if (v === 6) { if (!isPublicIpv6(host)) throw new Error("No se permiten IP privadas o reservadas."); }
  else {
    let addrs: { address: string }[];
    try { addrs = await lookup(host, { all: true, verbatim: true }); } catch { throw new Error("No se encontró ese dominio (DNS)."); }
    if (!addrs.length || addrs.some((a) => { const k = isIP(a.address); return k === 4 ? !isPublicIpv4(a.address) : k === 6 ? !isPublicIpv6(a.address) : true; })) throw new Error("El dominio apunta a una dirección no pública.");
  }
  url.hash = "";
  return url;
}
