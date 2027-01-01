// Herramientas avanzadas de depof: un panel con todas las funciones de entorno de desarrollo.
import { useState } from "react";
import { Activity, AppWindow, BarChart3, Database, History, MousePointerClick, MonitorSmartphone, Server, Users, Zap, Brain, Archive, ArrowLeft, BookOpen, Bug, ClipboardList, CopyX, FileCode2, ShieldCheck, FlaskConical, Gauge, Image as ImageIcon, KeyRound, ListTodo, MessageSquareText, NotebookPen, Palette, Replace, Network, Puzzle, Store, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActivityLog } from "./ActivityLog";
import { ApiDocs } from "./ApiDocs";
import { CodeComments } from "./CodeComments";
import { CodeNotes } from "./CodeNotes";
import { ColorPalette } from "./ColorPalette";
import { FindReplace } from "./FindReplace";
import { Diagram } from "./Diagram";
import { DuplicateCode } from "./DuplicateCode";
import { EnvVars } from "./EnvVars";
import { Extensions } from "./Extensions";
import { ImageEditor } from "./ImageEditor";
import { Marketplace } from "./Marketplace";
import { MultiWindow } from "./MultiWindow";
import { Performance } from "./Performance";
import { SmartMemory } from "./SmartMemory";
import { Tasks } from "./Tasks";
import { TestEnvs } from "./TestEnvs";
import { BackupsPack } from "./packs/BackupsPack";
import { FormsPack } from "./packs/FormsPack";
import { QualityPack } from "./packs/QualityPack";
import { SnippetsPack } from "./packs/SnippetsPack";
import { Analytics } from "./Analytics";
import { DbDesigner } from "./DbDesigner";
import { LiveCollab } from "./LiveCollab";
import { PerfCenter } from "./PerfCenter";
import { ResponsiveLab } from "./ResponsiveLab";
import { ServerCenter } from "./ServerCenter";
import { VisualEditor } from "./VisualEditor";
import type { ProContext } from "./types";

export type ToolId = "memoria" | "marketplace" | "multiventana" | "duplicados" | "diagramas" | "entorno" | "rendimiento" | "extensiones" | "actividad" | "tareas" | "imagenes" | "offline" | "errores" | "api" | "pruebas" | "comentarios" | "pack-formularios" | "pack-calidad" | "pack-copias" | "pack-fragmentos" | "buscar-reemplazar" | "paleta" | "notas" | "editor-visual" | "historial-global" | "analytics" | "servidores" | "responsive" | "db-visual" | "colaboracion" | "centro-rendimiento";
const TOOLS: { id: ToolId; title: string; description: string; icon: typeof Store; pack?: boolean; anim?: string }[] = [
  { id: "editor-visual", title: "Editor visual sincronizado", description: "Edita textos, imágenes, colores y secciones sobre la vista previa.", icon: MousePointerClick, pack: true },
  { id: "historial-global", title: "Historial global", description: "Instantáneas del proyecto entero y restaurarlo todo de una vez.", icon: History, pack: true },
  { id: "analytics", title: "Analytics", description: "Visitas, páginas populares, dispositivos y actividad de visitantes.", icon: BarChart3, pack: true },
  { id: "servidores", title: "Centro de servidores", description: "Estado, registros, errores y reinicios de tus webs con servidor.", icon: Server, pack: true },
  { id: "responsive", title: "Laboratorio responsive", description: "Móvil, tablet y computadora a la vez, y CSS para cada tamaño.", icon: MonitorSmartphone, pack: true },
  { id: "db-visual", title: "Diseñador de base de datos", description: "Tablas, relaciones y consultas con una interfaz gráfica.", icon: Database, pack: true },
  { id: "colaboracion", title: "Colaboración en vivo", description: "Quién edita ahora, con cursores y cambios en tiempo real.", icon: Users, pack: true },
  { id: "centro-rendimiento", title: "Centro de rendimiento", description: "Velocidad, accesibilidad, SEO y rendimiento de cada página.", icon: Zap, pack: true },
  { id: "buscar-reemplazar", title: "Buscar y reemplazar", description: "Busca en todos los archivos a la vez y reemplaza con vista previa.", icon: Replace, pack: true, anim: "depof-tool-swap" },
  { id: "paleta", title: "Paleta del proyecto", description: "Todos los colores de tu web: cópialos o cámbialos en todo el proyecto.", icon: Palette, pack: true, anim: "depof-tool-swing" },
  { id: "notas", title: "Notas del código", description: "Todos los // TODO, // !, // ? y // @ del espacio, por colores.", icon: NotebookPen, pack: true, anim: "depof-tool-goaway" },
  { id: "memoria", title: "Memoria inteligente", description: "Lo que el espacio aprende solo y lo que tu equipo decide recordar.", icon: Brain, pack: true },
  { id: "pack-formularios", title: "Pack Formularios", description: "Formularios para tu web con respuestas en su propia tabla y exportación CSV.", icon: ClipboardList, pack: true },
  { id: "pack-calidad", title: "Pack Calidad", description: "Auditoría de accesibilidad, SEO y enlaces rotos con puntuación.", icon: ShieldCheck, pack: true },
  { id: "pack-copias", title: "Pack Copias", description: "Copias completas en la base de datos Depof: compara, descarga o restaura.", icon: Archive, pack: true },
  { id: "pack-fragmentos", title: "Pack Fragmentos", description: "Tu biblioteca de código reutilizable para todos tus espacios.", icon: FileCode2, pack: true },
  { id: "marketplace", title: "Depof Marketplace", description: "Comparte y descubre proyectos, componentes y plantillas.", icon: Store },
  { id: "multiventana", title: "Modo multiventana", description: "Varios archivos, chats y vistas previas a la vez.", icon: AppWindow },
  { id: "duplicados", title: "Código duplicado", description: "Encuentra fragmentos repetidos y dónde están.", icon: CopyX },
  { id: "diagramas", title: "Generador de diagramas", description: "La estructura del proyecto en diagramas visuales.", icon: Network },
  { id: "entorno", title: "Variables de entorno", description: "Configuración pública y secretos seguros.", icon: KeyRound },
  { id: "rendimiento", title: "Monitor de rendimiento", description: "Detecta páginas lentas y problemas de carga.", icon: Gauge },
  { id: "extensiones", title: "Extensiones", description: "Instala extensiones para ampliar tu web.", icon: Puzzle },
  { id: "actividad", title: "Registro de actividad", description: "Quién hizo cada cambio y cuándo.", icon: Activity },
  { id: "tareas", title: "Gestor de tareas", description: "Tareas con estados y responsables.", icon: ListTodo },
  { id: "imagenes", title: "Editor de imágenes", description: "Crea y edita recursos gráficos del proyecto.", icon: ImageIcon },
  { id: "offline", title: "Modo sin conexión", description: "Trabaja sin internet y sincroniza al volver.", icon: WifiOff },
  { id: "errores", title: "Centro de errores", description: "Compilación, ejecución y consola: Depof Inspector.", icon: Bug },
  { id: "api", title: "Documentación API", description: "Docs interactivas de tus endpoints.", icon: BookOpen },
  { id: "pruebas", title: "Entornos de prueba", description: "Prueba cambios en una copia sin tocar la principal.", icon: FlaskConical },
  { id: "comentarios", title: "Comentarios en código", description: "Observaciones vinculadas a líneas concretas.", icon: MessageSquareText },
];

function Offline({ ctx }: { ctx: ProContext }) {
  const [status, setStatus] = useState("");
  return (
    <div className="space-y-3 text-sm">
      <p className={`rounded-lg border p-3 ${ctx.offline ? "border-orange-500/50 bg-orange-500/10" : "border-green-600/40 bg-green-600/10"}`}>
        {ctx.offline ? "🟠 Ahora mismo estás sin conexión. Ves la copia guardada en este dispositivo." : "🟢 Estás conectado. depof guarda automáticamente una copia de este espacio en tu dispositivo cada vez que lo abres."}
      </p>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Sin internet puedes abrir el espacio, leer archivos, ver la vista previa y seguir editando.</li>
        <li>Al pulsar Guardar sin conexión, el cambio queda pendiente en este dispositivo.</li>
        <li>Cuando vuelve internet, depof sube los cambios pendientes solo (conservando el historial de versiones).</li>
      </ul>
      <p>Cambios pendientes de subir: <b>{ctx.pendingOffline}</b></p>
      <Button size="sm" onClick={() => void ctx.saveOfflineCopy().then(() => setStatus("🟢 Copia guardada en este dispositivo."))}>Guardar copia ahora</Button>
      {status && <p>{status}</p>}
    </div>
  );
}

export function ProToolsDialog({ ctx, onClose, initialTool }: { ctx: ProContext; onClose: () => void; initialTool?: ToolId }) {
  const [tool, setTool] = useState<ToolId | null>(initialTool ?? null);
  const current = TOOLS.find((t) => t.id === tool);
  const open = (id: ToolId) => {
    if (id === "errores") { onClose(); ctx.openInspector(); return; }
    setTool(id);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Herramientas Pro">
      <div className="flex min-h-0 w-full max-w-6xl flex-col overflow-hidden border bg-background text-foreground sm:rounded-xl">
        <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
          {current && <Button variant="ghost" size="icon" onClick={() => setTool(null)} aria-label="Volver"><ArrowLeft /></Button>}
          <b className="font-mono text-primary">depof</b>
          <span className="min-w-0 flex-1 truncate font-semibold">{current ? current.title : "Herramientas Pro"}</span>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar"><X /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
          {!current && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {TOOLS.map((t) => {
                const Icon = t.icon;
                return (
                  <button key={t.id} onClick={() => open(t.id)} className="group flex items-start gap-3 rounded-lg border bg-card p-3 text-left transition hover:border-primary">
                    <Icon className={`mt-0.5 size-5 shrink-0 text-primary ${t.anim ?? ""}`} />
                    <span><b className="block text-sm">{t.title}{t.pack && <span className="ml-1.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">Nuevo</span>}</b><span className="text-xs text-muted-foreground">{t.description}</span></span>
                  </button>
                );
              })}
            </div>
          )}
          {tool === "editor-visual" && <VisualEditor ctx={ctx} />}
          {tool === "historial-global" && <div className="space-y-3"><p className="rounded-lg border bg-primary/5 p-3 text-sm">Guarda una instantánea del proyecto entero y vuelve a ella cuando quieras. «Restaurar todo» deja el proyecto exactamente como estaba (también quita lo que se añadió después).</p><BackupsPack ctx={ctx} /></div>}
          {tool === "analytics" && <Analytics ctx={ctx} />}
          {tool === "servidores" && <ServerCenter ctx={ctx} />}
          {tool === "responsive" && <ResponsiveLab ctx={ctx} />}
          {tool === "db-visual" && <DbDesigner ctx={ctx} />}
          {tool === "colaboracion" && <LiveCollab ctx={ctx} />}
          {tool === "centro-rendimiento" && <PerfCenter ctx={ctx} />}
          {tool === "memoria" && <SmartMemory ctx={ctx} />}
          {tool === "marketplace" && <Marketplace ctx={ctx} />}
          {tool === "multiventana" && <MultiWindow ctx={ctx} />}
          {tool === "duplicados" && <DuplicateCode ctx={ctx} />}
          {tool === "diagramas" && <Diagram ctx={ctx} />}
          {tool === "entorno" && <EnvVars ctx={ctx} />}
          {tool === "rendimiento" && <Performance ctx={ctx} />}
          {tool === "extensiones" && <Extensions ctx={ctx} />}
          {tool === "actividad" && <ActivityLog ctx={ctx} />}
          {tool === "tareas" && <Tasks ctx={ctx} />}
          {tool === "imagenes" && <ImageEditor ctx={ctx} />}
          {tool === "offline" && <Offline ctx={ctx} />}
          {tool === "api" && <ApiDocs ctx={ctx} />}
          {tool === "pruebas" && <TestEnvs ctx={ctx} />}
          {tool === "comentarios" && <CodeComments ctx={ctx} />}
          {tool === "buscar-reemplazar" && <FindReplace ctx={ctx} />}
          {tool === "paleta" && <ColorPalette ctx={ctx} />}
          {tool === "notas" && <CodeNotes ctx={ctx} />}
          {tool === "pack-formularios" && <FormsPack ctx={ctx} />}
          {tool === "pack-calidad" && <QualityPack ctx={ctx} />}
          {tool === "pack-copias" && <BackupsPack ctx={ctx} />}
          {tool === "pack-fragmentos" && <SnippetsPack ctx={ctx} />}
        </div>
      </div>
    </div>
  );
}
