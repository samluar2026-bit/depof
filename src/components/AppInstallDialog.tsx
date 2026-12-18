import { Button } from "@/components/ui/button";
import { AppWindow, Download, Globe, X } from "lucide-react";

export function AppInstallDialog({ spaceName, domain, logoUrl, onPublish, onClose }: { spaceName: string; domain: string | null; logoUrl?: string | null; onPublish: () => void; onClose: () => void }) {
  const download = () => {
    if (!domain) return;
    window.open(`/p/${domain}?instalar=1`, "_blank", "noopener");
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="App">
      <div className="relative w-full max-w-sm rounded-lg border bg-background p-5 shadow-lg">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Cerrar"><X className="size-5" /></button>
        <div className="flex flex-col items-center gap-3 pt-2 text-center">
          <div className="grid size-20 place-items-center overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow">
            {logoUrl ? <img src={logoUrl} alt="" className="size-full object-cover" /> : <AppWindow className="size-10" />}
          </div>
          <h2 className="font-mono text-lg font-bold">App de {spaceName}</h2>
          {domain ? (
            <>
              <p className="text-sm text-muted-foreground">Instala <b className="font-mono">{domain}</b> en tu celular o computadora como una app.</p>
              <Button className="w-full" onClick={download}><Download /> Descargar</Button>
              <div className="w-full space-y-1 rounded-md bg-muted p-3 text-left text-xs text-muted-foreground">
                <p><b>Android y PC:</b> se abre tu web, toca «Instalar app».</p>
                <p><b>iPhone:</b> en Safari toca Compartir → «Añadir a pantalla de inicio».</p>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Primero publica tu espacio para poder descargarlo como app.</p>
              <Button className="w-full" onClick={onPublish}><Globe /> Publicar</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
