const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function u16(view: DataView, offset: number, value: number) { view.setUint16(offset, value, true); }
function u32(view: DataView, offset: number, value: number) { view.setUint32(offset, value, true); }
function concat(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}
export type ZipEntry = { path: string; content: string; isFolder: boolean };
export function createZip(entries: ZipEntry[]) {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.path.replace(/^\/+/, ""));
    const imageData = !entry.isFolder && /^data:image\/[a-z0-9.+-]+;base64,/i.test(entry.content)
      ? entry.content.slice(entry.content.indexOf(",") + 1)
      : null;
    const data = entry.isFolder ? new Uint8Array() : imageData !== null
      ? Uint8Array.from(atob(imageData), (char) => char.charCodeAt(0))
      : encoder.encode(entry.content);
    const crc = crc32(data);
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    u32(view, 0, 0x04034b50); u16(view, 4, 20); u16(view, 6, 0x800); u16(view, 8, 0);
    u32(view, 14, crc); u32(view, 18, data.length); u32(view, 22, data.length); u16(view, 26, name.length);
    header.set(name, 30);
    local.push(header, data);
    const record = new Uint8Array(46 + name.length);
    const cv = new DataView(record.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x800); u16(cv, 10, 0);
    u32(cv, 16, crc); u32(cv, 20, data.length); u32(cv, 24, data.length); u16(cv, 28, name.length);
    u32(cv, 42, offset); record.set(name, 46); central.push(record);
    offset += header.length + data.length;
  }
  const centralData = concat(central);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50); u16(ev, 8, entries.length); u16(ev, 10, entries.length);
  u32(ev, 12, centralData.length); u32(ev, 16, offset);
  return new Blob([concat([...local, centralData, end])], { type: "application/zip" });
}
export async function readZip(file: File): Promise<ZipEntry[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let endOffset = -1;
  for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i++) {
    if (view.getUint32(i, true) === 0x06054b50) endOffset = i;
  }
  if (endOffset < 0) throw new Error("El ZIP no tiene un directorio válido.");
  const count = view.getUint16(endOffset + 10, true);
  let cursor = view.getUint32(endOffset + 16, true);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("El ZIP está dañado.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").some((part) => part === "..")) continue;
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    const isFolder = name.endsWith("/");
    if (isFolder) { entries.push({ path: name.replace(/\/$/, ""), content: "", isFolder: true }); continue; }
    let raw: Uint8Array;
    if (method === 0) raw = compressed;
    else if (method === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("Este navegador no admite descomprimir ZIP. Actualiza Chrome o Firefox.");
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw" as CompressionFormat));
      raw = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    try { entries.push({ path: name, content: decoder.decode(raw), isFolder: false }); }
    catch { /* La tabla actual almacena texto; los archivos binarios se omiten. */ }
  }
  return entries;
}
