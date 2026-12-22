// Cliente de Depof Licenses (habla con /api/public/licenses).
export type LicenseAccess = "owner" | "accepted" | "pending" | "rejected" | "none";
export type PublicLicense = { id: string; name: string; owner_name: string; logo: string | null; length: number; created_at: string; access: LicenseAccess };
export type LicenseRequest = { id: string; license_id: string; license_name: string; requester_name: string; updated_at: string };

export const LICENSE_REQUESTS_EVENT = "depof-license-requests-changed";

export async function licensesApi<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch("/api/public/licenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
  const data = await res.json().catch(() => ({ error: "Respuesta no válida del servidor." }));
  if (!res.ok || data?.error) throw new Error(data?.error || `Error ${res.status}`);
  return data as T;
}

// Reduce el logo a 96 px para guardarlo ligero.
export function resizeLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { reject(new Error("Elige una imagen PNG, JPG, WebP o GIF.")); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error("No se pudo preparar el logo.")); return; }
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      let data = canvas.toDataURL("image/webp", 0.85);
      if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/png");
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la imagen.")); };
    img.src = url;
  });
}
