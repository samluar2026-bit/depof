// Generación de imágenes para Def y Depof AI con el Gateway de Depof (Pollinations Sana, sin API key).
export type AiImage = { id: string; prompt: string; name: string; caption?: string | undefined; url: string };

const GATEWAY = "/v1/images/generations";

/** Nombre de archivo seguro: "Mi perro feliz" → "mi-perro-feliz". */
export function imageFileName(name: string) {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\.(png|jpe?g|webp)$/i, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return (base || "imagen-depof") + ".jpg";
}

/** Pide la imagen al Gateway de Depof y devuelve su URL (la imagen se dibuja al cargarla). */
export async function generateAiImage(input: { prompt: string; name?: string; caption?: string; size?: string }): Promise<AiImage> {
  const prompt = input.prompt.trim().slice(0, 1500);
  if (!prompt) throw new Error("Falta la descripción de la imagen.");
  const response = await fetch(GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "pollinations/sana", prompt, size: input.size ?? "768x768" }),
  });
  const data = await response.json().catch(() => null);
  const url = data?.data?.[0]?.url;
  if (!response.ok || typeof url !== "string") throw new Error(data?.error?.message || `El Gateway de imágenes respondió ${response.status}.`);
  return { id: Math.random().toString(36).slice(2, 10), prompt, name: (input.name || prompt).slice(0, 80), caption: input.caption?.slice(0, 200), url };
}

/** Descarga la imagen como Blob (Pollinations permite CORS). */
export async function imageBlob(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar la imagen (HTTP ${response.status}).`);
  return response.blob();
}

export async function imageDataUrl(url: string) {
  const blob = await imageBlob(url);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(blob);
  });
}

export async function downloadImage(image: AiImage) {
  const blob = await imageBlob(image.url);
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href; a.download = imageFileName(image.name);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}
