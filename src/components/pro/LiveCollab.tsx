// Colaboración en vivo: quién está editando, en qué archivo y rama, con cursores en tiempo real dentro del editor.
import { Radio, Users } from "lucide-react";
import type { ProContext } from "./types";

export function LiveCollab({ ctx }: { ctx: ProContext }) {
  const peers = ctx.livePeers ?? [];
  return (
    <div className="space-y-4 text-sm">
      <p className={`flex items-center gap-2 rounded-lg border p-3 ${ctx.liveConnected ? "border-green-600/40 bg-green-600/10" : "border-orange-500/50 bg-orange-500/10"}`}>
        <Radio className={`size-4 ${ctx.liveConnected ? "animate-pulse text-green-600" : "text-orange-500"}`} />
        {ctx.liveConnected ? "Conectado en vivo. Lo que escribes y tu cursor llegan al instante a quien tenga el mismo archivo abierto." : "Conectando con el canal en vivo…"}
      </p>
      <div className="rounded-lg border p-3">
        <p className="mb-2 flex items-center gap-1 font-semibold"><Users className="size-4 text-primary" />Ahora en el espacio ({peers.length + 1})</p>
        <ul className="space-y-2">
          <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-primary" /> <b>{ctx.userName}</b> <span className="text-xs text-muted-foreground">(tú{ctx.branchName ? ` · rama ${ctx.branchName}` : " · main"})</span></li>
          {peers.map((p) => (
            <li key={p.key} className="flex items-center gap-2">
              <span className={`size-3 rounded-full ${p.typing ? "animate-pulse" : ""}`} style={{ background: p.color }} />
              <b>{p.name}</b>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{p.path || "sin archivo abierto"}</span>
              <span className="text-xs text-muted-foreground">{p.branch === "main" ? "main" : "otra rama"}{p.typing ? " · escribiendo…" : ""}</span>
            </li>
          ))}
        </ul>
        {!peers.length && <p className="mt-2 text-xs text-muted-foreground">Comparte el espacio con tus colaboradores: cuando entren los verás aquí.</p>}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        <li>Cada persona tiene su color; su cursor aparece con su nombre dentro del editor.</li>
        <li>Con «Seguir en vivo» (arriba del editor) ves lo que escribe la otra persona letra por letra.</li>
        <li>Si alguien trabaja en otra rama, sus cambios no se mezclan con los tuyos.</li>
        <li>Para guardar, cada uno pulsa «Publish Changes» como siempre.</li>
      </ul>
    </div>
  );
}
