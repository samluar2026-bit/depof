import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Globe, Loader2, Lock, RotateCw, Search, X } from "lucide-react";
import { NextPreview } from "@/components/NextPreview";
import { DepofBrowserIcon } from "@/components/browser/DepofBrowserIcon";
import { buildPreview, buildPreviewPage, resolvePreviewPath } from "@/lib/preview";
import { edgeFromFiles, edgeRuntimeScript } from "@/lib/depofEdge";
import { DepofOfflinePage, useOnline } from "@/components/browser/DepofOfflineDino";
import { isNetworkError } from "@/lib/depofOffline";
import { getBrowserSiteByDomain, loadBrowserSiteFiles, searchBrowserSites, type BrowserSite } from "@/lib/depofBrowser";

/** Letras de «Depof» con los colores del buscador. */
export function DepofBrowserWordmark({ className = "" }: { className?: string }) {
  const letters: [string, string][] = [["D", "#4285F4"], ["e", "#EA4335"], ["p", "#FBBC05"], ["o", "#4285F4"], ["f", "#34A853"]];
  return (
    <span className={`inline-flex select-none items-baseline font-semibold tracking-tight ${className}`} aria-label="Depof">
      {letters.map(([l, c], i) => <span key={i} style={{ color: c }} className="depof-browser-letter" aria-hidden="true">{l}</span>)}
    </span>
  );
}

function SiteLogo({ site, className = "size-7" }: { site: Pick<BrowserSite, "logo" | "title">; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-white ${className}`}>
      {site.logo ? <img src={site.logo} alt="" className="size-full object-cover" /> : <Globe className="size-1/2 text-slate-500" />}
    </span>
  );
}

/** Pantalla completa estilo Google: busca webs publicadas en Depof y ábrelas en una vista previa real. */
export function DepofBrowser({ onClose, initialDomain }: { onClose: () => void; initialDomain?: string | undefined }) {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [results, setResults] = useState<BrowserSite[] | null>(null);
  const [recent, setRecent] = useState<BrowserSite[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<BrowserSite | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const online = useOnline();
  const [netDown, setNetDown] = useState(false);
  useEffect(() => { if (online) setNetDown(false); }, [online]);

  useEffect(() => { void searchBrowserSites("", 8).then(setRecent).catch(() => {}); inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (!initialDomain) return;
    void getBrowserSiteByDomain(initialDomain).then((s) => { if (s) setOpen(s); }).catch(() => {});
  }, [initialDomain]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { if (open) setOpen(null); else onClose(); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const run = useCallback(async (q: string, lucky = false) => {
    setSubmitted(q); setLoading(true); setError("");
    try {
      const rows = await searchBrowserSites(q);
      setResults(rows);
      if (lucky && rows[0]) setOpen(rows[0]);
    } catch (e) { const msg = e instanceof Error ? e.message : "No se pudo buscar."; if (!navigator.onLine || isNetworkError(msg)) setNetDown(true); setError(msg); setResults([]); }
    finally { setLoading(false); }
  }, []);
  const onSubmit = (e: FormEvent) => { e.preventDefault(); void run(query); };

  const searchBox = (big: boolean) => (
    <form onSubmit={onSubmit} role="search" className={`flex w-full items-center gap-3 rounded-full border border-slate-200 bg-white px-4 text-slate-900 shadow-sm transition-shadow hover:shadow-md focus-within:shadow-md ${big ? "h-12 max-w-xl" : "h-11 max-w-2xl"}`}>
      <Search className="size-4 shrink-0 text-slate-500" />
      <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busca webs publicadas en Depof" aria-label="Buscar en Depof Browser" className="min-w-0 flex-1 bg-transparent text-base outline-none" />
      {query && <button type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} className="rounded-full p-1 text-slate-500 hover:bg-slate-100" aria-label="Borrar"><X className="size-4" /></button>}
    </form>
  );

  return (
    <div className="depof-browser fixed inset-0 z-[60] flex flex-col bg-white text-slate-900" role="dialog" aria-modal="true" aria-label="Depof Browser">
      {(!online || netDown) && !open ? (
        <>
          <header className="flex items-center justify-end gap-2 p-3">
            <button onClick={onClose} className="rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Cerrar Depof Browser"><X className="size-5" /></button>
          </header>
          <DepofOfflinePage onRetry={() => { setNetDown(false); if (submitted !== null) void run(submitted); }} />
        </>
      ) : open ? <BrowserSiteView key={open.id} site={open} onBack={() => setOpen(null)} onClose={onClose} /> : submitted === null ? (
        <>
          <header className="flex items-center justify-end gap-2 p-3">
            <button onClick={onClose} className="rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Cerrar Depof Browser"><X className="size-5" /></button>
          </header>
          <main className="flex flex-1 flex-col items-center px-4 pt-[12vh]">
            <div className="depof-browser-hero flex items-center gap-3">
              <DepofBrowserIcon className="size-12 text-slate-800 sm:size-14" />
              <DepofBrowserWordmark className="text-6xl sm:text-7xl" />
            </div>
            <p className="mb-7 mt-1 text-sm text-slate-500">Browser</p>
            {searchBox(true)}
            <div className="mt-7 flex gap-3">
              <button onClick={() => void run(query)} className="rounded-md bg-slate-100 px-4 py-2 text-sm hover:shadow">Buscar con Depof</button>
              <button onClick={() => void run(query, true)} className="rounded-md bg-slate-100 px-4 py-2 text-sm hover:shadow">Voy a tener suerte</button>
            </div>
            {recent.length > 0 && (
              <div className="mt-12 w-full max-w-xl">
                <p className="mb-3 text-center text-xs text-slate-500">Webs publicadas hace poco</p>
                <div className="flex flex-wrap justify-center gap-4">
                  {recent.map((s) => (
                    <button key={s.id} onClick={() => setOpen(s)} className="depof-browser-tile flex w-20 flex-col items-center gap-1.5 rounded-lg p-2 hover:bg-slate-100" title={s.title}>
                      <SiteLogo site={s} className="size-11" />
                      <span className="w-full truncate text-center text-xs">{s.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </main>
          <footer className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs text-slate-500">Depof Browser · solo muestra webs publicadas en Depof</footer>
        </>
      ) : (
        <>
          <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 px-4 py-3 sm:px-6">
            <button onClick={() => { setSubmitted(null); setResults(null); }} className="flex items-center gap-1.5" aria-label="Inicio de Depof Browser"><DepofBrowserIcon className="size-7 text-slate-800" /><DepofBrowserWordmark className="text-2xl" /></button>
            <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">{searchBox(false)}</div>
            <button onClick={onClose} className="ml-auto rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Cerrar Depof Browser"><X className="size-5" /></button>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:pl-[calc(1.5rem+164px)]">
            {loading ? <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="size-4 animate-spin" /> Buscando…</div>
              : error ? <p role="alert" className="py-6 text-sm text-red-600">{error}</p>
              : results && results.length === 0 ? (
                <div className="max-w-xl py-6 text-sm">
                  <p>No encontramos webs {submitted ? <>para <b>{submitted}</b></> : "publicadas todavía"}.</p>
                  <p className="mt-3 text-slate-500">Prueba con otras palabras o con el dominio, por ejemplo <span className="font-mono">hola.com</span>.</p>
                </div>
              ) : (
                <>
                  <p className="mb-4 text-xs text-slate-500">{results?.length ?? 0} {results?.length === 1 ? "resultado" : "resultados"}</p>
                  <ol className="max-w-2xl space-y-7">
                    {results?.map((s, i) => (
                      <li key={s.id} className="depof-browser-result" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
                        <button onClick={() => setOpen(s)} className="group block w-full text-left">
                          <div className="flex items-center gap-3">
                            <SiteLogo site={s} />
                            <div className="min-w-0 leading-tight">
                              <p className="truncate text-sm">{s.title}</p>
                              <p className="truncate text-xs text-slate-500">https://{s.domain}{s.is_private && <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-slate-100 px-1 text-[10px]"><Lock className="size-2.5" /> Privada</span>}</p>
                            </div>
                          </div>
                          <h3 className="mt-1 text-xl text-[#1a0dab] group-hover:underline">{s.title}</h3>
                        </button>
                        {s.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{s.description}</p>}
                      </li>
                    ))}
                  </ol>
                </>
              )}
          </main>
        </>
      )}
    </div>
  );
}

/** La web abierta: barra de navegador con logo, título y dominio; abajo la vista previa real del espacio. */
export function BrowserSiteView({ site, onBack, onClose }: { site: BrowserSite; onBack?: () => void; onClose?: () => void }) {
  const [files, setFiles] = useState<{ path: string; content: string }[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const online = useOnline();
  useEffect(() => { if (online && error && isNetworkError(error)) setReload((n) => n + 1); }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true; setFiles(null); setError("");
    void loadBrowserSiteFiles(site.space_id).then((list) => { if (alive) setFiles(list); }).catch((e) => { if (alive) setError(e instanceof Error ? e.message : "No se pudo abrir la web."); });
    return () => { alive = false; };
  }, [site.space_id, reload]);

  const fallback = useMemo(() => {
    if (!files) return "";
    if (!files.length) return "<!doctype html><meta charset=utf-8><body style='font-family:system-ui;display:grid;place-items:center;height:100vh;color:#64748b'>Esta web todavía no tiene archivos.</body>";
    return edgeRuntimeScript(edgeFromFiles(files), site.space_id) + buildPreview(files, files.find((f) => f.path === "index.html") ?? files[0], { spaceId: site.space_id });
  }, [files, site.space_id]);
  const buildPage = useCallback((path: string) => files ? edgeRuntimeScript(edgeFromFiles(files), site.space_id) + buildPreviewPage(files, resolvePreviewPath(files, path), { spaceId: site.space_id }) : "", [files, site.space_id]);

  return (
    <div className="depof-browser-open flex min-h-0 flex-1 flex-col bg-white text-slate-900">
      {/* Pestaña */}
      <div className="flex items-end gap-2 bg-slate-200 px-2 pt-2">
        <div className="flex min-w-0 max-w-xs items-center gap-2 rounded-t-lg bg-white px-3 py-1.5 text-xs">
          <SiteLogo site={site} className="size-4" />
          <span className="truncate">{site.title}</span>
        </div>
        {onClose && <button onClick={onClose} className="mb-1 ml-auto rounded-full p-1 text-slate-600 hover:bg-slate-300" aria-label="Cerrar Depof Browser"><X className="size-4" /></button>}
      </div>
      {/* Barra de dirección */}
      <div className="flex items-center gap-1 border-b border-slate-200 px-2 py-1.5">
        {onBack && <button onClick={onBack} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Volver a los resultados"><ArrowLeft className="size-4" /></button>}
        <button onClick={() => setReload((n) => n + 1)} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Recargar"><RotateCw className="size-4" /></button>
        <div className="ml-1 flex min-w-0 flex-1 items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm">
          <Lock className="size-3.5 shrink-0 text-slate-500" />
          <span className="truncate"><span className="text-slate-500">https://</span>{site.domain}</span>
        </div>
        <DepofBrowserIcon className="ml-1 hidden size-5 text-slate-700 sm:block" />
      </div>
      {/* Logo y título de la web */}
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-2">
        <SiteLogo site={site} className="size-8" />
        <div className="min-w-0 leading-tight"><p className="truncate text-sm font-semibold">{site.title}</p>{site.description && <p className="truncate text-xs text-slate-500">{site.description}</p>}</div>
      </div>
      <div className="relative min-h-0 flex-1">
        {!online || (error && isNetworkError(error)) ? <div className="absolute inset-0 flex flex-col"><DepofOfflinePage onRetry={() => setReload((n) => n + 1)} /></div>
          : error ? <p role="alert" className="p-6 text-sm text-red-600">{error}</p>
          : !files ? <div className="absolute inset-0 grid place-items-center"><div className="flex flex-col items-center gap-3 text-sm text-slate-500"><DepofBrowserIcon className="depof-browser-loading size-10 text-slate-700" />Abriendo {site.domain}…</div></div>
          : <div key={reload} className="depof-browser-page absolute inset-0 flex flex-col"><NextPreview files={files} fallback={fallback} nodeUrl={`/node/${site.space_id}`} previewBase={`/api/public/preview/${site.space_id}/`} buildPage={buildPage} title={site.title} className="min-h-0 w-full flex-1 border-0 bg-white" hideChrome /></div>}
      </div>
    </div>
  );
}
