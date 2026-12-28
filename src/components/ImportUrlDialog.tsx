import { useState } from "react";
import { Check, Download, Link2, Loader2, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { importWebFromUrl, normalizeImportUrl } from "@/lib/importFromUrl";

type SpaceFile = { id: string; path: string; is_folder: boolean; content: string };

export function ImportUrlDialog({ spaceId, userName, files, fitsInStorage, onImported, onClose }: {
  spaceId: string;
  userName: string;
  files: SpaceFile[];
  fitsInStorage: (addedBytes: number) => boolean;
  onImported: (result: { url: string; path: string; files: number; warnings: string[] }) => void | Promise<void>;
  onClose: () => void;
}) {
  const [url, setUrl] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [step, setStep] = useState<"form" | "loading" | "done">("form");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const run = async () => {
    setError("");
    const parsed = normalizeImportUrl(url);
    if ("error" in parsed) { setError(parsed.error); return; }
    if (!authorized) { setError("Confirma que tienes autorización y licencia para importar los archivos de esta web."); return; }
    setStep("loading");
    try {
      const existingAssets = new Set(files.filter((f) => f.path.startsWith("public/assets/")).map((f) => f.path.slice("public/assets/".length)));
      const result = await importWebFromUrl(parsed.url, existingAssets);
      const known = new Set(files.map((f) => f.path));
      const rootIndex = files.find((f) => f.path === "index.html" && !f.is_folder);
      const replaceIndex = !rootIndex || confirm(`Este espacio ya tiene un index.html. ¿Reemplazarlo con la web de ${result.host}?\n\nAceptar: se reemplaza (la versión actual queda en el historial).\nCancelar: se guarda en la carpeta importado/${result.host}/.`);
      const folder = `importado/${result.host}`;
      const htmlPath = replaceIndex ? "index.html" : `${folder}/index.html`;
      const finalWarnings = replaceIndex ? result.warnings : [...result.warnings, `La web se guardó en ${htmlPath}; la vista previa sigue mostrando tu index.html principal.`];

      const rows: { space_id: string; path: string; is_folder: boolean; content: string; version_initialized: boolean }[] = [];
      const folders = new Set<string>();
      if (result.assets.length) { folders.add("public"); folders.add("public/assets"); }
      if (!replaceIndex) { folders.add("importado"); folders.add(folder); }
      for (const path of folders) if (!known.has(path)) rows.push({ space_id: spaceId, path, is_folder: true, content: "", version_initialized: false });
      for (const asset of result.assets) rows.push({ space_id: spaceId, path: asset.path, is_folder: false, content: asset.content, version_initialized: true });
      let htmlTarget = htmlPath;
      if (!replaceIndex && known.has(htmlTarget)) { let copy = 1; while (known.has(`${folder}/index (copia ${copy}).html`)) copy++; htmlTarget = `${folder}/index (copia ${copy}).html`; }
      if (!(replaceIndex && rootIndex)) rows.push({ space_id: spaceId, path: htmlTarget, is_folder: false, content: result.html, version_initialized: true });

      const addedBytes = rows.reduce((sum, row) => sum + new Blob([row.content]).size, 0) + (replaceIndex && rootIndex ? new Blob([result.html]).size - new Blob([rootIndex.content ?? ""]).size : 0);
      if (!fitsInStorage(addedBytes)) { setStep("form"); return; }
      const operations = [
        ...rows.map((row) => ({ action: "create", path: row.path, content: row.content, is_folder: row.is_folder })),
        ...(replaceIndex && rootIndex ? [{ action: "update", path: rootIndex.path, content: result.html }] : []),
      ];
      if (operations.length) {
        const { error: requestError } = await supabase.rpc("submit_space_change" as never, {
          p_space_id: spaceId,
          p_author_name: userName,
          p_summary: `Importó una web desde ${result.host} (${operations.length} operaciones)`,
          p_operations: operations,
        } as never);
        if (requestError) throw new Error(`No se pudieron enviar los cambios a revisión: ${requestError.message}`);
      }
      setWarnings(finalWarnings);
      await onImported({ url: result.pageUrl, path: htmlTarget, files: result.assets.length + 1, warnings: finalWarnings });
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo importar la web.");
      setStep("form");
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Importar archivos por URL">
      <div className="relative w-full max-w-md rounded-lg border bg-background p-5 shadow-lg">
        {step !== "loading" && <button onClick={onClose} className="absolute right-3 top-3 text-muted-foreground" aria-label="Cerrar"><X className="size-4" /></button>}
        <div className="mb-4 flex items-center gap-2"><Link2 className="size-5 text-primary" /><h2 className="font-semibold">Importar archivos por URL</h2></div>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (step === "form") void run(); }}>
          <div className="space-y-1">
            <label htmlFor="import-url" className="text-sm font-medium">URL de la web</label>
            <Input id="import-url" autoFocus placeholder="hola.com" value={url} disabled={step !== "form"} onChange={(event) => { setUrl(event.target.value); setError(""); }} inputMode="url" autoComplete="off" />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={authorized} disabled={step !== "form"} onChange={(event) => setAuthorized(event.target.checked)} />
            <span>Tengo autorización y licencia para importar los archivos de esta web.</span>
          </label>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <div className="flex justify-center">
            <Button type="submit" className="min-w-40" disabled={step !== "form"} aria-live="polite">
              {step === "loading" ? <><Loader2 className="animate-spin" />Importando…</> : step === "done" ? <><Check />Importado</> : <><Download />Importar</>}
            </Button>
          </div>
          {step === "done" && (
            <div className="space-y-2">
              <p className="text-center text-sm text-muted-foreground">La importación se envió a «Cambios». Los archivos aparecerán cuando el propietario la autorice.</p>
              {warnings.length > 0 && <p className="flex items-center justify-center gap-1 text-xs text-orange-500"><TriangleAlert className="size-3.5" />Hay {warnings.length} aviso{warnings.length === 1 ? "" : "s"} arriba en tu espacio.</p>}
              <Button type="button" variant="outline" className="w-full" onClick={onClose}>Salir</Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Solo importa archivos de cualquier URL web con autorización y licencia. Se admiten webs .com, .pe o .app. Si un archivo no podemos ejecutarlo en la vista previa, te avisaremos.</p>
        </form>
      </div>
    </div>
  );
}
