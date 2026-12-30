import { LoaderCircle } from "lucide-react";

/** Gorro de Navidad de Depof (el mismo de las tarjetas de espacios). */
export function DepofHat({ className = "h-5 w-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 34 25" aria-hidden="true">
      <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D93636" stroke="#A91F2B" strokeWidth=".8" strokeLinejoin="round" />
      <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F05A4A" opacity=".72" />
      <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#F7F4EC" stroke="#D8D2C7" strokeWidth=".8" />
      <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".8" />
      <circle cx="30.2" cy="14.1" r="3" fill="#FFFDF7" stroke="#D8D2C7" strokeWidth=".8" />
    </svg>
  );
}

/** Rueda girando con el gorro de Navidad de Depof encima (final de listas vacías). */
export function DepofHatWheel({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground sm:col-span-2" aria-hidden={label ? undefined : true}>
      <span className="relative inline-flex size-12 items-center justify-center">
        <LoaderCircle className="size-10 animate-spin text-primary [animation-duration:1.6s] motion-reduce:animate-none" />
        <DepofHat className="depof-hat-bob pointer-events-none absolute -right-2 -top-3 h-6 w-8" />
      </span>
      {label && <span className="text-xs">{label}</span>}
    </div>
  );
}

export type DepofLoadError = { code: string; message: string };

/** Aviso al final de la lista cuando falla cargar los espacios: muestra el error real. */
export function DepofLoadFailed({ error, onRetry }: { error: DepofLoadError; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/5 p-4 sm:col-span-2">
      <DepofHat className="mt-0.5 h-7 w-9 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-red-600 dark:text-red-400">Falló, lo estamos revisando.</p>
        <p className="mt-1 break-words font-mono text-xs text-muted-foreground">Código: {error.code} · {error.message}</p>
        {onRetry && <button type="button" onClick={onRetry} className="mt-2 rounded-md border px-3 py-1 text-xs font-medium hover:bg-muted">Reintentar</button>}
      </div>
    </div>
  );
}
