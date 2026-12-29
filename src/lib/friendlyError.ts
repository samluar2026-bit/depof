// Convierte errores crudos (por ejemplo una página HTML de error 500 del servidor) en un mensaje legible.
// Evita que en la pantalla aparezca código HTML sin sentido cuando el servidor falla antes de responder.
export function friendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const text = (raw || "").trim();
  if (!text) return fallback;
  const looksHtml = /<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]|<\/(div|pre|script|style)>/i.test(text);
  if (looksHtml) {
    const status = text.match(/\b(5\d\d|4\d\d)\b/)?.[1];
    return `El servidor no pudo procesar la petición${status ? ` (HTTP ${status})` : ""}. No se publicó nada. Recarga la página e inténtalo de nuevo en unos segundos; si sigue pasando, prueba desde la web publicada.`;
  }
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
}
