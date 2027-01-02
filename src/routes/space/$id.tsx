import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChristmasGarland } from "@/components/christmas/ChristmasGarland";
import { submitSpaceChangeResult } from "@/lib/spaceChanges";
import { useLiveCollab } from "@/components/live/useLiveCollab";
import { LiveAvatars, LiveFileBanner } from "@/components/live/LiveBar";
import { TestsDialog } from "@/components/godmode/TestsDialog";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/depof-client";
import { authClient } from "@/integrations/supabase/authClient";
import { useUserName } from "@/lib/user";
import { roleKey, useSpaceRoles, type RolePermissions } from "@/lib/spaceRoles";
import { RoleDialog } from "@/components/roles/RoleDialog";
import { RoleNotices } from "@/components/roles/RoleNotices";
import { RolesListDialog } from "@/components/roles/RolesListDialog";
import { ShareButton, ShareSpaceDialog } from "@/components/ShareSpaceDialog";
import { ImportDepofButton, ImportDepofDialog } from "@/components/DepofPackImport";
import { DepofPackBar } from "@/components/DepofPackBar";
import { TemplatesButton, TemplatesDialog } from "@/components/TemplatesDialog";
import { GenerateVideoDialog } from "@/components/video/GenerateVideoDialog";
import { ManageVideosDialog } from "@/components/video/ManageVideosDialog";
import { DepofVideoIcon, ManageVideosIcon } from "@/components/video/VideoIcons";
import { listVideos } from "@/lib/depofVideo";
import { AssetsButton, SpaceAssetsDialog, UploadImageButton, UploadImageConfirmDialog, type SpaceAsset } from "@/components/SpaceAssetsDialog";
import type { TemplateFiles } from "@/lib/depofTemplates";
import { Button } from "@/components/ui/button";
import { PublishDialog } from "@/components/PublishDialog";
import { AppInstallDialog } from "@/components/AppInstallDialog";
import { getAuthEnabled, setAuthEnabled } from "@/lib/depofAuth";
import { PublishGithubDialog } from "@/components/PublishGithubDialog";
import { GithubPagesDialog } from "@/components/GithubPagesDialog";
import { CustomDomainDialog } from "@/components/CustomDomainDialog";
import { PublishNetlifyDialog } from "@/components/PublishNetlifyDialog";
import { SecretsDialog } from "@/components/SecretsDialog";
import { useServerFn } from "@tanstack/react-start";
import { hasSecret, listProxyKeys, revokeProxyKey } from "@/lib/secrets.functions";
import { buildPreview, buildPreviewPage, getImagePreviewSource, isImagePreviewFile, resolvePreviewPath } from "@/lib/preview";
import { showRealPage } from "@/lib/realPage";
import { DepofInspectorDialog } from "@/components/DepofInspectorDialog";
import { CloudflareIcon, DepofEdgeDialog } from "@/components/DepofEdgeDialog";
import { StripeDialog } from "@/components/StripeDialog";
import { edgeFromFiles, edgeRuntimeScript } from "@/lib/depofEdge";
import { NextPreview } from "@/components/NextPreview";
import { SpreadsheetPreview, isSpreadsheetFile } from "@/components/SpreadsheetPreview";
import { PdfPreview, isPdfFile } from "@/components/PdfPreview";
import { BACKEND_CHANGED_EVENT, getSpaceBackend } from "@/lib/spaceBackend";
import { VuePreviewSelector } from "@/components/VuePreviewSelector";
import { AiAvatar } from "@/components/AiAvatar";
import { DepofChristmasHat, DepofLogo } from "@/components/DepofLogo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tag, Github, CloudUpload, Eye, Maximize, X, FilePlus, FolderPlus, Database, Save, Trash2, Eraser, Globe, KeyRound, Info, Image as ImageIcon, Music, Video, Coins, History, GitPullRequest, RotateCcw, PackageCheck, Pencil, HardDrive, TriangleAlert, Upload, Download, Users, UserMinus, AppWindow, ShieldCheck, ShieldOff, Unplug, Flag, Search, Lock, LockKeyhole, BarChart3, Flame, Copy, SquareTerminal, SearchCheck, PanelsTopLeft, LayoutGrid, WifiOff, Link2, CreditCard, Radar, Palette, Loader2, Stamp, Sparkles, BookOpen } from "lucide-react";
import { SitePasswordDialog } from "@/components/SitePasswordDialog";
import { SeoDialog } from "@/components/SeoDialog";
import { DepofBrowser } from "@/components/browser/DepofBrowser";
import { DepofBrowserIcon } from "@/components/browser/DepofBrowserIcon";
import { PublishBrowserDialog } from "@/components/browser/PublishBrowserDialog";
import { IndexDialog } from "@/components/IndexDialog";
import { useWatermark, WatermarkBadge, WatermarkDialog } from "@/components/DepofWatermark";
import { withWatermark, type Watermark } from "@/lib/depofWatermark";
import { DesignerButton } from "@/components/DesignerButton";
import { TerminalDialog } from "@/components/TerminalDialog";
import { TinyFishDialog } from "@/components/TinyFishDialog";
import { TrainModelDialog } from "@/components/TrainModelDialog";
import { ApiTesterDialog } from "@/components/ApiTesterDialog";
import { Send } from "lucide-react";
import { BrainCircuit } from "lucide-react";
import { BrowserDialog } from "@/components/BrowserDialog";
import { TinyFishIcon } from "@/components/TinyFishIcon";
import { Chromium, Boxes } from "lucide-react";
import { STARTER_README } from "@/lib/starterSpace";
import { getVisitStats, sitePasswordEnabled, type VisitStats } from "@/lib/depofSite";
import { DepofAiPanel } from "@/components/DepofAiPanel";
import { SpaceChangesDialog } from "@/components/SpaceChangesDialog";
import { SmartCodeEditor } from "@/components/SmartCodeEditor";
import { DefFormatEditor } from "@/components/DefFormatEditor";
import { IdeCompilationDialog } from "@/components/IdeCompilationDialog";
import { createZip } from "@/lib/zip";
import { DatabaseDialog } from "@/components/DatabaseDialog";
import { MYSQL_DEFAULT_HOST, mysqlHost } from "@/lib/depofMysql";
import { ImportUrlDialog } from "@/components/ImportUrlDialog";
import { DEPOF_DB_HOST, spaceDbBytes } from "@/lib/depofDb";
import { CollaboratorChat } from "@/components/CollaboratorChat";
import { ReportUsersDialog } from "@/components/ReportUsersDialog";
import { ProToolsDialog, type ToolId as ProToolId } from "@/components/pro/ProToolsDialog";
import { Brain, Gauge, Cpu } from "lucide-react";
import { DepofModelsDialog } from "@/components/DepofModelsDialog";
import { ExportGithubDialog } from "@/components/godmode/ExportGithubDialog";
import { ImportGithubDialog, type GithubImportResult } from "@/components/godmode/ImportGithubDialog";
import { SecurityAuditDialog } from "@/components/godmode/SecurityAuditDialog";
import { ImageOptimizerDialog } from "@/components/godmode/ImageOptimizerDialog";
import { ThemeDialog } from "@/components/godmode/ThemeDialog";
import { I18nDialog } from "@/components/godmode/I18nDialog";
import { ToggleRuntimeDialog } from "@/components/godmode/ToggleRuntimeDialog";
import { A11Y_PATH, SEARCH_PATH, a11yRuntime, searchRuntime } from "@/components/godmode/runtimes";
import { buildSearchIndex } from "@/components/godmode/texts";
import { ShieldAlert, ImageDown, Paintbrush, Languages, Accessibility, TextSearch, ListChecks } from "lucide-react";
import { logActivity, isMetaPath, readMeta, writeMeta, metaPath, type ActivityEntry } from "@/lib/depofMeta";
import { recordDuoEdits } from "@/lib/depofDuo";
import { readQueue, readSnapshot, saveSnapshot, writeQueue } from "@/lib/depofOffline";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { ArrowDownAZ } from "lucide-react";
import { SpaceRepoHome } from "@/components/SpaceRepoHome";
import { BranchSelector } from "@/components/branches/BranchSelector";
import { isBranchPath, mergeOps, overlayBranch, readBranches, saveBranch, type Branch, type BranchOp } from "@/lib/depofBranches";
import { FolderClosed, FileCode2 } from "lucide-react";
import { PreviewHideToggle } from "@/components/PreviewHideToggle";
import { DepofResumer } from "@/components/DepofResumer";
import { injectDepofResumer } from "@/lib/depofResumerEmbed";
import { TestRunnerButton, TestRunnerDialog } from "@/components/TestRunnerDialog";
import { prependHtml } from "@/lib/depofTests";
import { isPrivatePath, loadPrivateItems, setFilePrivate, type PrivateItem } from "@/lib/filePrivacy";
const DepofDesign = lazy(() => import("@/components/design/DepofDesign"));

export const Route = createFileRoute("/space/$id")({
  head: () => ({ meta: [
    { title: "Espacio — depof" },
    { name: "description", content: "Edita archivos y mira la vista previa de tu web." },
    { property: "og:title", content: "Espacio — depof" },
    { property: "og:description", content: "Edita archivos y mira la vista previa de tu web." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SpaceRoute,
});

// /space/{id}?vista=real abre la vista previa real: la web guardada del espacio como página completa, sin iframe.
function SpaceRoute() {
  const [real, setReal] = useState<boolean | null>(null);
  useEffect(() => { setReal(new URLSearchParams(window.location.search).get("vista") === "real"); }, []);
  if (real === null) return <main className="grid min-h-screen place-items-center font-mono text-muted-foreground">Cargando…</main>;
  return real ? <RealPreview /> : <SpacePage />;
}

function RealPreview() {
  const { id } = Route.useParams();
  const [error, setError] = useState("");
  useEffect(() => {
    void (async () => {
      const { data, error: err } = await fetchAllRows((from, to) => supabase.from("files").select("path, content, is_folder").eq("space_id", id).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to));
      if (err) { setError(err.message); return; }
      const list = (data ?? []).filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content ?? "" }));
      if (!list.length) { setError("Este espacio todavía no tiene archivos."); return; }
      // La Vista real lleva la misma marca de agua que la web publicada.
      const wm = await fetch(`/api/public/watermark?space_id=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.ok ? r.json() as Promise<Watermark> : null).catch(() => null);
      const resumerMeta = list.find((file) => file.path === ".depof/resumer.json");
      let resumerConfig: { enabled?: boolean; mode?: "code" | "scheduled" } = {};
      try { resumerConfig = JSON.parse(resumerMeta?.content ?? "{}"); } catch { /* */ }
      const { data: spaceInfo } = await supabase.from("spaces").select("name").eq("id", id).maybeSingle();
      const page = withWatermark(buildPreview(list, list.find((f) => f.path === "index.html") ?? list[0], { spaceId: id }), id, wm);
      showRealPage(resumerConfig.enabled && resumerConfig.mode === "scheduled" ? injectDepofResumer(page, id, spaceInfo?.name ?? "Vista previa", list) : page);
    })();
  }, [id]);
  return <main className="grid min-h-screen place-items-center p-6 text-center font-mono text-muted-foreground">{error || "Cargando vista previa real…"}</main>;
}

function getProxyDisplayId(spaceId: string, keyName: string) {
  const input = `${spaceId}:${keyName}`;
  let first = 2166136261;
  let second = 2246822519;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 3266489917);
  }
  return `DEPOF-${(first >>> 0).toString(16).padStart(8, "0")}${(second >>> 0).toString(16).padStart(8, "0")}`.toUpperCase();
}

type FileVersion = { id: string; content: string; created_at: string };
type FileRow = { id: string; path: string; is_folder: boolean; content: string; created_at?: string | null; updated_at?: string | null; versions?: unknown; version_initialized?: boolean };

function getFileVersions(file: FileRow | null | undefined): FileVersion[] {
  return Array.isArray(file?.versions) ? file.versions as FileVersion[] : [];
}
type AgentFileChange = { action: "update" | "create"; path: string; content: string } | { action: "delete"; path: string };
type PendingSpaceOperation = { action: "update" | "create"; path: string; content: string; is_folder?: boolean } | { action: "delete"; path: string };
type Member = { id: string; user_name: string; status: string };
const SPACE_LOGO_PATH = metaPath("space-logo");
// undefined = el espacio no tiene logo compartido todavía; null = se quitó a propósito.
function readSharedLogo(rows: { path: string; content: string | null }[]): string | null | undefined {
  const row = rows.find((item) => item.path === SPACE_LOGO_PATH);
  if (!row) return undefined;
  try {
    const logo = (JSON.parse(row.content ?? "{}") as { logo?: unknown }).logo;
    return typeof logo === "string" && /^data:image\/(png|jpeg|webp|gif);base64,/.test(logo) && logo.length <= 80000 ? logo : null;
  } catch { return null; }
}

type Space = { id: string; name: string; owner_name: string; domain: string | null; logo_url?: string | null; web_version?: number | string | null; is_private?: boolean };

// Cada espacio conserva 5 GB y cada cuenta recibe una bolsa adicional compartida de 70 GB.
const SPACE_STORAGE_LIMIT = 5 * 1024 * 1024 * 1024;
const CHRISTMAS_STORAGE_BONUS = 70 * 1024 * 1024 * 1024;

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getContentSize(content: string | null | undefined) {
  return new TextEncoder().encode(content ?? "").length;
}

function SpacePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [leavingSpace, setLeavingSpace] = useState(false);
  const { name, ready } = useUserName();
  const { roles, refresh: refreshRoles } = useSpaceRoles(id);
  const [roleFor, setRoleFor] = useState<string | null>(null);
  const [rolesListOpen, setRolesListOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [videosOpen, setVideosOpen] = useState(false);
  const [space, setSpace] = useState<Space | null>(null);
  const [mainFiles, setFiles] = useState<FileRow[]>([]);
  // Ramas: cada quien puede trabajar en su rama; publicar ahí no toca main (lo del dueño).
  const [activeBranchId, setActiveBranchIdState] = useState<string | null>(() => { try { return localStorage.getItem(`depof:rama:${id}`) || null; } catch { return null; } });
  const setActiveBranchId = (value: string | null) => { setActiveBranchIdState(value); try { if (value) localStorage.setItem(`depof:rama:${id}`, value); else localStorage.removeItem(`depof:rama:${id}`); } catch { /* sin almacenamiento local */ } };
  const branches = useMemo(() => readBranches(mainFiles), [mainFiles]);
  const activeBranch = useMemo(() => branches.find((b) => b.id === activeBranchId) ?? null, [branches, activeBranchId]);
  const files = useMemo(() => overlayBranch(mainFiles.filter((f) => !isBranchPath(f.path)), activeBranch), [mainFiles, activeBranch]);
  const [renamedNames, setRenamedNames] = useState<Record<string, string>>({});
  const [namesLoadedFor, setNamesLoadedFor] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [currentFolderPath, setCurrentFolderPath] = useState("");
  const [fileSearch, setFileSearch] = useState("");
  // Botón «Organizar»: al tocarlo se ordenan todos los archivos (carpetas primero, luego por tipo y nombre) y se oculta su texto.
  const [filesOrganized, setFilesOrganized] = useState(false);
  useEffect(() => { try { setFilesOrganized(localStorage.getItem(`depof:organize-files:${id}`) === "1"); } catch { /* sin almacenamiento */ } }, [id]);
  const organizeFiles = () => { setFilesOrganized(true); try { localStorage.setItem(`depof:organize-files:${id}`, "1"); } catch { /* sin almacenamiento */ } };
  const [infoFile, setInfoFile] = useState<FileRow | null>(null);
  const [imagePreviewFile, setImagePreviewFile] = useState<FileRow | null>(null);
  // Archivos privados (solo el propietario los abre) y aviso de arriba.
  const [privateItems, setPrivateItems] = useState<PrivateItem[]>([]);
  const [privacyBusy, setPrivacyBusy] = useState<string | null>(null);
  const [topNotice, setTopNotice] = useState<{ id: number; text: string; success?: boolean } | null>(null);
  const showTopNotice = (text: string, success = false) => { const n = Date.now(); setTopNotice({ id: n, text, success }); window.setTimeout(() => setTopNotice((c) => (c?.id === n ? null : c)), 3200); };
  const [testsOpen, setTestsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [compileOpen, setCompileOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [edgeOpen, setEdgeOpen] = useState(false);
  // Herramientas "modo dios": cada una con su propio botón.
  const [godTool, setGodTool] = useState<null | "github" | "github-import" | "security" | "images" | "theme" | "i18n" | "a11y" | "search" | "tests">(null);
  const [stripeOpen, setStripeOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesRefresh, setChangesRefresh] = useState(0);
  const [noAiRename, setNoAiRename] = useState(false);
  const [renamerBusy, setRenamerBusy] = useState(false);
  const [renamerNotice, setRenamerNotice] = useState("");
  const [stagedOperations, setStagedOperations] = useState<PendingSpaceOperation[]>([]);
  const [stagedByAi, setStagedByAi] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [full, setFull] = useState(false);
  const [dbOpen, setDbOpen] = useState(false);
  // «Añadir tu propio backend»: si el espacio tiene su Supabase, el botón Base de datos muestra ese enlace.
  const [backendHost, setBackendHost] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void getSpaceBackend(id).then((b) => { if (alive) setBackendHost(b?.host ?? null); });
    const onChange = (e: Event) => { const d = (e as CustomEvent<{ spaceId: string; host: string | null }>).detail; if (d?.spaceId === id) setBackendHost(d.host); };
    window.addEventListener(BACKEND_CHANGED_EVENT, onChange);
    return () => { alive = false; window.removeEventListener(BACKEND_CHANGED_EVENT, onChange); };
  }, [id]);
  const [mysqlOpen, setMysqlOpen] = useState(false);
  const [mysqlHostName, setMysqlHostName] = useState(MYSQL_DEFAULT_HOST);
  useEffect(() => { void mysqlHost().then(setMysqlHostName); }, []);
  const [collaboratorChatOpen, setCollaboratorChatOpen] = useState(false);
  const [reportUsersOpen, setReportUsersOpen] = useState(false);
  const [proOpen, setProOpen] = useState(false);
  // Depof models: todos los modelos sin API key (comando chatdepofAi) y proxies JSON del espacio.
  const [modelsOpen, setModelsOpen] = useState(false);
  const [proInitialTool, setProInitialTool] = useState<ProToolId | undefined>(undefined);
  const [designOpen, setDesignOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [pendingOffline, setPendingOffline] = useState(0);
  const [publishOpen, setPublishOpen] = useState(false);
  const [appOpen, setAppOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [tinyfishOpen, setTinyfishOpen] = useState<null | { message?: string }>(null);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [trainOpen, setTrainOpen] = useState(false);
  const [apiTesterOpen, setApiTesterOpen] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [publishBrowserOpen, setPublishBrowserOpen] = useState(false);
  const [depofBrowserOpen, setDepofBrowserOpen] = useState<string | false>(false);
  const [panelCompatibility, setPanelCompatibility] = useState(true);
  const [panelCompatibilityBusy, setPanelCompatibilityBusy] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [authOn, setAuthOn] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordOn, setPasswordOn] = useState(false);
  const [visits, setVisits] = useState<VisitStats | null>(null);
  const [publishGithubOpen, setPublishGithubOpen] = useState(false);
  const [githubPagesOpen, setGithubPagesOpen] = useState(false);
  const [customDomainOpen, setCustomDomainOpen] = useState(false);
  const [publishNetlifyOpen, setPublishNetlifyOpen] = useState(false);
  const [aiPublishDomain, setAiPublishDomain] = useState<string | null>(null);
  const [secretsOpen, setSecretsOpen] = useState(false);
  const [secretSaved, setSecretSaved] = useState(true);
  const [proxyDialogOpen, setProxyDialogOpen] = useState(false);
  const [proxyKeys, setProxyKeys] = useState<string[]>([]);
  const [proxyLoadError, setProxyLoadError] = useState("");
  const [loadingProxyKeys, setLoadingProxyKeys] = useState(false);
  const [revokingProxyKey, setRevokingProxyKey] = useState<string | null>(null);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [storageFullOpen, setStorageFullOpen] = useState(false);
  const [storageFullDismissed, setStorageFullDismissed] = useState(false);
  const [resettingSpace, setResettingSpace] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importDepofOpen, setImportDepofOpen] = useState(false);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [pickedImage, setPickedImage] = useState<File | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [highlightAsset, setHighlightAsset] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importUrlOpen, setImportUrlOpen] = useState(false);
  // Avisos de la última importación por URL: archivos que la vista previa no puede ejecutar.
  const [urlImportNotice, setUrlImportNotice] = useState<{ url: string; warnings: string[] } | null>(null);
  useEffect(() => {
    try { const saved = localStorage.getItem(`depof:url-import-warnings:${id}`); setUrlImportNotice(saved ? JSON.parse(saved) : null); } catch { setUrlImportNotice(null); }
  }, [id]);
  const saveUrlImportNotice = (notice: { url: string; warnings: string[] } | null) => {
    setUrlImportNotice(notice);
    try { if (notice) localStorage.setItem(`depof:url-import-warnings:${id}`, JSON.stringify(notice)); else localStorage.removeItem(`depof:url-import-warnings:${id}`); } catch { /* Sin almacenamiento local, el aviso dura esta sesión. */ }
  };
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [dbBytes, setDbBytes] = useState(0);
  const [accountStorage, setAccountStorage] = useState({ usedBytes: 0, limitBytes: SPACE_STORAGE_LIMIT + CHRISTMAS_STORAGE_BONUS, loaded: false });
  const refreshDbBytes = () => { void spaceDbBytes(id).then(setDbBytes); };
  // Los datos de la base de datos también cuentan dentro del almacenamiento de la cuenta.
  useEffect(() => { refreshDbBytes(); const t = setInterval(refreshDbBytes, 10000); return () => clearInterval(t); }, [id]);
  useEffect(() => { let active = true; void readMeta<{ enabled?: boolean }>(id, "panel-compat", { enabled: true }).then((value) => { if (active) setPanelCompatibility(value.enabled !== false); }).catch(() => { if (active) setPanelCompatibility(true); }); return () => { active = false; }; }, [id]);
  useEffect(() => { let active = true; void readMeta<{ noRename?: boolean }>(id, "renombrador", { noRename: false }).then((value) => { if (active) setNoAiRename(space?.is_private === true || value.noRename === true); }).catch(() => { if (active) setNoAiRename(space?.is_private === true); }); return () => { active = false; }; }, [id, space?.is_private]);

  const checkSecret = useServerFn(hasSecret);
  const getProxyKeys = useServerFn(listProxyKeys);
  const revokeOneProxy = useServerFn(revokeProxyKey);
  useEffect(() => { let active = true; void authClient.auth.getSession().then(({ data }) => { const accessToken = data.session?.access_token; if (!accessToken) { if (active) setSecretSaved(false); return; } return checkSecret({ data: { spaceId: id, accessToken } }).then((r) => { if (active) setSecretSaved(r.saved); }); }).catch(() => {}); return () => { active = false; }; }, [id, checkSecret]);
  useEffect(() => {
    let active = true;
    const refreshCredits = async () => {
      try {
        const response = await fetch("https://gcvxwimitqytrracyjlt.supabase.co/functions/v1/depof-credits", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: "sb_publishable_QKh21pteda4AGgpd2Y3Kkw_1gfc_1rh" },
          body: JSON.stringify({ spaceId: id }),
        });
        if (!response.ok) return;
        const data = await response.json();
        if (active && Number.isInteger(data?.credits) && data.credits >= 0) setCreditBalance(data.credits);
      } catch { /* Keep the last known balance if the network is unavailable. */ }
    };
    void refreshCredits();
    const timer = setInterval(() => { void refreshCredits(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [id]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(`depof:file-display-names:${id}`);
      const parsed = stored ? JSON.parse(stored) : {};
      setRenamedNames(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {});
    } catch {
      setRenamedNames({});
    }
    setNamesLoadedFor(id);
  }, [id]);
  useEffect(() => {
    if (namesLoadedFor !== id) return;
    try {
      localStorage.setItem(`depof:file-display-names:${id}`, JSON.stringify(renamedNames));
    } catch { /* Keep the current names for this session if storage is unavailable. */ }
  }, [id, namesLoadedFor, renamedNames]);

  const displayName = (file: FileRow) => renamedNames[file.id] || file.path.split("/").pop() || file.path;
  const stageSpaceOperations = (operations: PendingSpaceOperation[]) => {
    setStagedOperations((current) => {
      const next = [...current];
      for (const operation of operations) {
        const index = next.findIndex((item) => item.path === operation.path);
        if (index < 0) { next.push(operation); continue; }
        const previous = next[index];
        if (!previous) { next.push(operation); continue; }
        if (previous.action === "create" && operation.action === "delete") { next.splice(index, 1); continue; }
        if (previous.action === "create" && operation.action === "update") { next[index] = { ...previous, content: operation.content }; continue; }
        if (previous.action === "delete" && operation.action === "create") {
          const existing = files.find((file) => file.path === operation.path);
          if (existing && !existing.is_folder) next[index] = { action: "update", path: operation.path, content: operation.content };
          else if (existing?.is_folder) next.push(operation);
          else next[index] = operation;
          continue;
        }
        next[index] = operation;
      }
      return next;
    });
  };

  // Archivos tal como quedarán al pulsar «Publish Changes» (para Generar Un vídeo / Gestionar los vídeos).
  const filesWithStaged = useMemo(() => {
    let out = files.map((f) => ({ path: f.path, is_folder: f.is_folder, content: f.content as string | null }));
    for (const op of stagedOperations) {
      if (op.action === "delete") { out = out.filter((f) => f.path !== op.path && !f.path.startsWith(op.path + "/")); continue; }
      const i = out.findIndex((f) => f.path === op.path);
      const row = { path: op.path, is_folder: !!("is_folder" in op && op.is_folder), content: op.content };
      if (i >= 0) out[i] = { ...out[i]!, content: op.content }; else out.push(row);
    }
    return out;
  }, [files, stagedOperations]);
  const hasVideos = useMemo(() => listVideos(filesWithStaged).length > 0, [filesWithStaged]);

  const publishChanges = async () => {
    if (!canEdit || !name || !stagedOperations.length) return;
    if (activeBranch) {
      // En una rama: los cambios se guardan SOLO en la rama. main (lo del dueño) no cambia.
      const next = { ...activeBranch, updatedAt: new Date().toISOString(), ops: mergeOps(activeBranch.ops, stagedOperations as BranchOp[], (path) => mainFiles.some((f) => f.path === path)) };
      try { await saveBranch(id, next); }
      catch (e) { alert("No se pudieron guardar los cambios en la rama: " + (e instanceof Error ? e.message : String(e))); return; }
      void logActivity(id, name, `publicó ${stagedOperations.length} cambio(s) en la rama «${next.name}»`, undefined, "main no cambió");
      setStagedOperations([]);
      setStagedByAi(false);
      showTopNotice(`🌿 Guardado en la rama «${next.name}». main no cambió.`);
      await load();
      return;
    }
    const actions = stagedOperations.reduce((counts, item) => ({ ...counts, [item.action]: (counts[item.action] ?? 0) + 1 }), {} as Record<string, number>);
    const summary = `${stagedByAi ? "Propuesta preparada por Depof AI. " : ""}Propuso ${actions["create"] ?? 0} creaciones, ${actions["update"] ?? 0} ediciones y ${actions["delete"] ?? 0} eliminaciones. Rutas: ${stagedOperations.slice(0, 3).map((item) => item.path).join(", ")}${stagedOperations.length > 3 ? " y más" : ""}.`;
    const { error, autoApproved, autoError } = await submitSpaceChangeResult(id, name, summary, stagedOperations as never);
    if (error) { alert("No se pudieron publicar los cambios: " + error.message); return; }
    if (!isOwner) void recordDuoEdits(id, name, stagedOperations.filter((o) => o.action === "update").map((o) => o.path)).catch(() => {});
    setStagedOperations([]);
    setStagedByAi(false);
    setChangesRefresh((value) => value + 1);
    if (autoApproved) { showTopNotice("⚡ Autorizado automáticamente. Ya está en tu espacio."); await load(); return; }
    if (autoError) showTopNotice("No se pudo autorizar solo: " + autoError + ". Quedó en «Cambios».");
    setChangesOpen(true);
  };
  const switchBranch = (branchId: string | null) => {
    setStagedOperations([]);
    setStagedByAi(false);
    setCurrentId(null);
    setActiveBranchId(branchId);
    void load();
  };
  const bringBranchToMain = (branch: Branch) => {
    if (!isOwner) return;
    if (!confirm(`¿Traer los ${branch.ops.length} cambio(s) de «${branch.name}» (de ${branch.author}) a main? Quedarán preparados para que los revises y pulses «Publish Changes».`)) return;
    setCurrentId(null);
    setActiveBranchId(null);
    setStagedOperations(branch.ops as PendingSpaceOperation[]);
    showTopNotice(`🌿 Cambios de «${branch.name}» listos en main. Revisa y pulsa «Publish Changes».`);
  };
  const load = async () => {
    const [s, f, m] = await Promise.all([
      supabase.from("spaces").select("*").eq("id", id).maybeSingle(),
      fetchAllRows((from, to) => supabase.from("files").select("*").eq("space_id", id).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to)),
      supabase.from("members").select("*").eq("space_id", id),
    ]);
    void loadPrivateItems(id).then(setPrivateItems).catch(() => {});
    let localLogo: string | null = null;
    try { localLogo = localStorage.getItem(`depof:space-logo:${id}`); } catch { /* Local storage may be unavailable. */ }
    // Logo del espacio web compartido: se guarda en el espacio (.depof/space-logo.json) para que lo vean
    // todos (dueño, colaboradores y visitantes). El de este navegador solo queda como respaldo antiguo.
    const sharedLogo = readSharedLogo((f.data ?? []) as { path: string; content: string | null }[]);
    if (sharedLogo !== undefined) localLogo = sharedLogo;
    // Modo sin conexión: si no hay red, usamos la copia guardada en este dispositivo.
    if (s.error || f.error) {
      const snap = await readSnapshot(id);
      if (snap) {
        const queue = await readQueue(id);
        const cachedFiles = (snap.files as FileRow[]).map((file) => { const change = queue.find((q) => q.fileId === file.id); return change ? { ...file, content: change.content } : file; });
        setSpace({ ...(snap.space as Space), logo_url: localLogo }); setFiles(cachedFiles); setMembers((snap.members as Member[]) ?? []);
        setOffline(true); setPendingOffline(queue.length);
        return;
      }
    }
    setSpace(s.data ? { ...s.data, logo_url: localLogo } : null);
    setFiles(f.data ?? []); setMembers(m.data ?? []);
    if (s.data && f.data) { setOffline(false); void saveSnapshot(id, { space: s.data, files: f.data, members: m.data ?? [] }); }
  };
  // Sube los cambios guardados sin conexión cuando vuelve internet.
  const flushOffline = async () => {
    const queue = await readQueue(id);
    if (!queue.length) { setPendingOffline(0); return; }
    stageSpaceOperations(queue.map((change) => ({ action: "update" as const, path: change.path, content: change.content })));
    await writeQueue(id, []);
    setPendingOffline(0);
    setOffline(false);
  };
  useEffect(() => {
    const goOnline = () => { void flushOffline(); };
    const goOffline = () => setOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    void readQueue(id).then((q) => { setPendingOffline(q.length); if (q.length && navigator.onLine) void flushOffline(); });
    return () => { window.removeEventListener("online", goOnline); window.removeEventListener("offline", goOffline); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, name]);
  useEffect(() => { void load(); const t = setInterval(() => { void supabase.from("members").select("*").eq("space_id", id).then((r) => setMembers(r.data ?? [])); }, 4000); return () => clearInterval(t); }, [id]);
  // Refresca los archivos para que todos vean en vivo cuánto espacio compartido se ha gastado.
  useEffect(() => {
    const t = setInterval(() => { if (!navigator.onLine) return; void readQueue(id).then((q) => { if (q.length) return; void fetchAllRows((from, to) => supabase.from("files").select("*").eq("space_id", id).not("path", "like", ".depof/publicaciones/%").order("path").range(from, to)).then((r) => { if (r.data) setFiles(r.data); }); }); }, 10000);
    return () => clearInterval(t);
  }, [id]);
  useEffect(() => {
    const t = setInterval(() => {
      if (!navigator.onLine) return;
      void supabase.from("spaces").select("web_version").eq("id", id).maybeSingle().then(({ data }) => {
        if (data) {
          const serverVersion = Number(data.web_version ?? 1);
          setSpace((current) => current && Number(current.web_version ?? 1) !== serverVersion ? { ...current, web_version: serverVersion } : current);
        }
      });
    }, 10000);
    return () => clearInterval(t);
  }, [id]);

  const current = files.find((f) => f.id === currentId);
  // Quien no es el propietario no recibe los archivos privados (RLS): se muestran solo su nombre y el candado.
  const listedFiles = useMemo(() => {
    const have = new Set(files.map((f) => f.path));
    const locked: FileRow[] = privateItems.filter((p) => !have.has(p.path)).map((p) => ({ id: `privado:${p.path}`, path: p.path, is_folder: p.is_folder, content: "" }));
    return locked.length ? [...files, ...locked].sort((a, b) => a.path.localeCompare(b.path)) : files;
  }, [files, privateItems]);
  const visibleFiles = useMemo(() => listedFiles.filter((f) => {
    const slash = f.path.lastIndexOf("/");
    const parent = slash >= 0 ? f.path.slice(0, slash) : "";
    return parent === currentFolderPath;
  }), [listedFiles, currentFolderPath]);
  const searchedFiles = useMemo(() => {
    const query = fileSearch.trim().toLocaleLowerCase();
    if (!query) return [];
    return listedFiles.filter((file) => displayName(file).toLocaleLowerCase().includes(query) || file.path.toLocaleLowerCase().includes(query));
  }, [listedFiles, fileSearch, renamedNames]);
  const filesToDisplay = useMemo(() => {
    const list = fileSearch.trim() ? searchedFiles : visibleFiles;
    if (!filesOrganized) return list;
    const ext = (file: FileRow) => { const n = displayName(file); const dot = n.lastIndexOf("."); return dot > 0 ? n.slice(dot + 1).toLocaleLowerCase() : ""; };
    return [...list].sort((a, b) => {
      if (a.is_folder !== b.is_folder) return a.is_folder ? -1 : 1;
      const byType = ext(a).localeCompare(ext(b), "es");
      if (byType !== 0) return byType;
      return displayName(a).localeCompare(displayName(b), "es", { numeric: true, sensitivity: "base" });
    });
  }, [fileSearch, searchedFiles, visibleFiles, filesOrganized, renamedNames]);
  useEffect(() => { setDraft(current?.content ?? ""); }, [currentId]);

  const infoDate = infoFile?.updated_at ?? infoFile?.created_at ?? null;
  const infoSize = infoFile
    ? infoFile.is_folder
      ? files.filter((file) => !file.is_folder && file.path.startsWith(`${infoFile.path}/`)).reduce((total, file) => total + getContentSize(file.content), 0)
      : getContentSize(infoFile.content)
    : 0;

  const normalizeUserName = (value: string | null | undefined) => (value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const isOwner = !!space && normalizeUserName(space.owner_name) === normalizeUserName(name);
  const me = members.find((m) => normalizeUserName(m.user_name) === normalizeUserName(name));
  // Permisos que el dueño fijó para este colaborador (el dueño nunca tiene restricciones).
  const myPerms: RolePermissions = isOwner ? {} : roles.find((r) => r.member_key === roleKey(name))?.permissions ?? {};
  const canEdit = isOwner || (me?.status === "approved" && !myPerms.block_edit);

  const canPublish = canEdit && !myPerms.block_publish;
  const canExport = !myPerms.block_export;
  const roleOf = (user: string) => roles.find((r) => r.member_key === roleKey(user));
  const pending = members.filter((m) => m.status === "pending");
  const collaborators = members.filter((m) => m.status === "approved" && m.user_name !== space?.owner_name);
  // «Oculta» de la vista previa (para grabar vídeo): se recuerda en este navegador por espacio.
  const [previewHidden, setPreviewHidden] = useState(false);
  const [resumerEnabled, setResumerEnabled] = useState(false);
  const [resumerMode, setResumerMode] = useState<"code" | "scheduled">("scheduled");
  const [resumerConfirm, setResumerConfirm] = useState(false);
  useEffect(() => { let alive = true; void readMeta<{ enabled?: boolean; mode?: "code" | "scheduled" }>(id, "resumer", { enabled: false }).then((value) => { if (alive) { setResumerEnabled(value.enabled === true); setResumerMode(value.mode === "code" ? "code" : "scheduled"); } }).catch(() => {}); return () => { alive = false; }; }, [id]);
  const saveResumerEnabled = async (mode: "code" | "scheduled") => {
    try {
      if (resumerEnabled) {
        if (resumerMode === "code") {
          const htmlFile = files.find((file) => !file.is_folder && /\.html?$/i.test(file.path));
          if (htmlFile) {
            const cleanedHtml = htmlFile.content.replace(/<script>\(function\(\)\{if\(window\.__depofResumerLoaded\).*?<\/script>/s, "");
            if (cleanedHtml !== htmlFile.content) stageSpaceOperations([{ action: "update", path: htmlFile.path, content: cleanedHtml }]);
          }
        }
        await writeMeta(id, "resumer", { enabled: false, mode: resumerMode, updated_at: new Date().toISOString() });
        setResumerEnabled(false);
      } else if (mode === "scheduled") {
        await writeMeta(id, "resumer", { enabled: true, mode: "scheduled", updated_at: new Date().toISOString() });
        setResumerMode("scheduled");
        setResumerEnabled(true);
      } else {
        const htmlFile = files.find((file) => !file.is_folder && /\.html?$/i.test(file.path));
        if (!htmlFile) { alert("No encontré un archivo HTML para insertar Depof Resumer."); return; }
        if (htmlFile.content.includes("window.__depofResumerLoaded")) {
          alert("Depof Resumer ya está insertado en el código de esta web.");
          setResumerEnabled(true);
          setResumerConfirm(false);
          return;
        }
        const sourceFiles = files.filter((file) => !file.is_folder).map((file) => ({ path: file.path, content: file.content ?? "" }));
        const updatedHtml = injectDepofResumer(htmlFile.content, id, space?.name ?? "Mi web", sourceFiles);
        stageSpaceOperations([{ action: "update", path: htmlFile.path, content: updatedHtml }]);
        await writeMeta(id, "resumer", { enabled: true, mode: "code", updated_at: new Date().toISOString() });
        setResumerMode("code");
        setResumerEnabled(true);
      }
      setResumerConfirm(false);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar Depof Resumer.");
    }
  };
  useEffect(() => { try { setPreviewHidden(localStorage.getItem(`depof:preview-oculta:${id}`) === "1"); } catch { /* */ } }, [id]);
  const shownHidden = previewHidden;
  const togglePreviewHidden = () => setPreviewHidden((v) => { const next = !v; try { localStorage.setItem(`depof:preview-oculta:${id}`, next ? "1" : "0"); } catch { /* */ } return next; });
  const ocultaToggle = <PreviewHideToggle hidden={shownHidden} onToggle={togglePreviewHidden} />;
  // Marca de agua: la misma que se ve en la web publicada y en «Publicar con servidor».
  const { wm, setWm } = useWatermark(id, space?.owner_name);
  const liveFiles = useMemo(() => files.map((f) => (f.id === currentId ? { ...f, content: draft } : f)), [files, currentId, draft]);
  // Multijugador en vivo: quién está aquí, qué archivo tiene abierto y lo que escribe.
  const live = useLiveCollab({ spaceId: id, name: name ?? "", path: current && !current.is_folder ? current.path : "", draft, dirty: !!current && draft !== current.content, canEdit, branch: activeBranch?.id ?? "main" });
  // Vista previa sin tirones: se reconstruye cuando dejas de escribir 250 ms (no en cada tecla),
  // así el editor responde al instante y la web de la vista previa no se recarga a cada letra.
  const [vuePreviewVersion, setVuePreviewVersion] = useState<"3.5.48" | "3.6.0-rc.21">(() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem(`depof:vue-preview-version:${id}`) : null;
      return saved === "3.6.0-rc.21" ? "3.6.0-rc.21" : "3.5.48";
    } catch { return "3.5.48"; }
  });
  useEffect(() => {
    try { localStorage.setItem(`depof:vue-preview-version:${id}`, vuePreviewVersion); } catch { /* preferencia local opcional */ }
  }, [id, vuePreviewVersion]);
  const [previewDraft, setPreviewDraft] = useState(draft);
  const spaceBytes = useMemo(() => files.reduce((sum, f) => sum + (f.is_folder ? 0 : (f.content?.length ?? 0)), 0), [files]);
  useEffect(() => {
    if (previewDraft === draft) return;
    // Webs grandes: cuanto más pesa el espacio, más espera antes de reconstruir (máx. 900 ms) para no trabar el editor.
    const timer = window.setTimeout(() => setPreviewDraft(draft), spaceBytes > 2_000_000 ? 900 : spaceBytes > 500_000 ? 500 : 250);
    return () => window.clearTimeout(timer);
  }, [draft, previewDraft, spaceBytes]);
  useEffect(() => { setPreviewDraft(current?.content ?? ""); }, [currentId]);
  const previewFiles = useMemo(() => files.map((f) => (f.id === currentId ? { ...f, content: previewDraft } : f)), [files, currentId, previewDraft]);
  const hasVuePreview = previewFiles.some((file) => !file.is_folder && /\.vue$/i.test(file.path))
    && !previewFiles.some((file) => !file.is_folder && /\.(jsx|tsx)$/.test(file.path))
    && !previewFiles.some((file) => !file.is_folder && /\.(js|ts|mjs)$/.test(file.path) && /from\s*['"]lit(?:\/[^'"]*)?['"]/.test(file.content));
  const preview = useMemo(() => {
    return prependHtml(edgeRuntimeScript(edgeFromFiles(previewFiles), id), buildPreview(previewFiles, previewFiles.find((f) => f.id === currentId), { spaceId: id, vueVersion: vuePreviewVersion }));
  }, [previewFiles, currentId, id, vuePreviewVersion]);
  // Vista previa con URL real (/api/public/preview/<espacio>/…): páginas al navegar dentro de ella.
  const previewBase = `/api/public/preview/${id}/`;
  const previewPagePath = current && !current.is_folder && /\.(html?|depof)$/i.test(current.path) ? current.path : "index.html";
  const buildPreviewAt = useCallback((path: string) => {
    const list = previewFiles.filter((f) => !f.is_folder);
    return edgeRuntimeScript(edgeFromFiles(previewFiles), id) + buildPreviewPage(list, resolvePreviewPath(list, path), { spaceId: id, vueVersion: vuePreviewVersion });
  }, [previewFiles, id, vuePreviewVersion]);
  const historyVersions = getFileVersions(current).slice().reverse();
  const spaceUsedBytes = useMemo(() => files.reduce((total, file) => total + getContentSize(file.content), 0), [files]) + dbBytes;
  useEffect(() => {
    if (!space?.owner_name) return;
    let active = true;
    const refreshAccountStorage = async () => {
      let knownSpaceCount = 1;
      try {
        const spacesResult = await supabase.from("spaces").select("id").eq("owner_name", space.owner_name);
        if (spacesResult.error) throw spacesResult.error;
        const spaceIds = (spacesResult.data ?? []).map((item) => item.id);
        knownSpaceCount = Math.max(1, spaceIds.length);
        if (!spaceIds.length) {
          if (active) setAccountStorage({ usedBytes: spaceUsedBytes, limitBytes: SPACE_STORAGE_LIMIT + CHRISTMAS_STORAGE_BONUS, loaded: true });
          return;
        }
        const databaseBytes = await Promise.all(spaceIds.map((spaceId) => spaceDbBytes(spaceId)));
        const allFiles: { content: string | null }[] = [];
        for (let from = 0; ; from += 500) {
          const page = await supabase.from("files").select("content").in("space_id", spaceIds).order("id").range(from, from + 499);
          if (page.error) throw page.error;
          allFiles.push(...(page.data ?? []));
          if (!page.data || page.data.length < 500) break;
        }
        const filesBytes = allFiles.reduce((total, file) => total + getContentSize(file.content), 0);
        const used = filesBytes + databaseBytes.reduce((total, bytes) => total + bytes, 0);
        if (active) setAccountStorage({ usedBytes: used, limitBytes: SPACE_STORAGE_LIMIT * spaceIds.length + CHRISTMAS_STORAGE_BONUS, loaded: true });
      } catch (error) {
        console.error("[Depof] No se pudo calcular el almacenamiento compartido:", error);
        if (active) setAccountStorage({
          usedBytes: spaceUsedBytes,
          limitBytes: SPACE_STORAGE_LIMIT * knownSpaceCount + CHRISTMAS_STORAGE_BONUS,
          loaded: false,
        });
      }
    };
    void refreshAccountStorage();
    const interval = window.setInterval(refreshAccountStorage, 30000);
    return () => { active = false; window.clearInterval(interval); };
  }, [space?.owner_name, files, dbBytes, spaceUsedBytes]);
  const usedBytes = accountStorage.loaded ? accountStorage.usedBytes : spaceUsedBytes;
  const storageLimitBytes = accountStorage.limitBytes;
  const remainingBytes = Math.max(0, storageLimitBytes - usedBytes);
  const usedPercent = Math.min(100, (usedBytes / storageLimitBytes) * 100);
  const storageFull = remainingBytes <= 0;
  useEffect(() => {
    if (storageFull && !storageFullDismissed) setStorageFullOpen(true);
    if (!storageFull) { setStorageFullOpen(false); setStorageFullDismissed(false); }
  }, [storageFull, storageFullDismissed]);
  // Devuelve true si el cambio cabe; si no, muestra la pantalla de espacio lleno.
  const fitsInStorage = (addedBytes: number) => {
    if (addedBytes <= 0) return true;
    if (usedBytes + addedBytes <= storageLimitBytes) return true;
    setStorageFullOpen(true);
    return false;
  };

  useEffect(() => { void getAuthEnabled(id).then(setAuthOn).catch(() => {}); }, [id]);
  useEffect(() => { void sitePasswordEnabled(id).then(setPasswordOn).catch(() => {}); }, [id]);
  // Visitas de la web publicada: se actualizan cada 15 segundos.
  const publishedDomain = space?.domain ?? null;
  useEffect(() => {
    if (!publishedDomain) { setVisits(null); return; }
    const refresh = () => { void getVisitStats(id).then(setVisits).catch(() => {}); };
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [id, publishedDomain]);
  // Logos antiguos guardados solo en este navegador: si quien edita tiene uno y el espacio aún no tiene
  // logo compartido, se sube una vez para que lo vean todos.
  useEffect(() => {
    if (!space?.logo_url || !canEdit || offline) return;
    if (files.some((item) => item.path === SPACE_LOGO_PATH)) return;
    let local: string | null = null;
    try { local = localStorage.getItem(`depof:space-logo:${id}`); } catch { /* */ }
    if (!local || local !== space.logo_url) return;
    void writeMeta(id, "space-logo", { logo: local, by: name, at: new Date().toISOString() }).catch(() => {});
  }, [space?.logo_url, canEdit, offline, files, id, name]);
  if (!ready) return <div className="min-h-screen bg-background" />;
  if (!name) return <div className="p-8">Primero <Link to="/" className="text-primary underline">entra con tu nombre</Link>.</div>;
  if (!space) return <div className="p-8 text-muted-foreground">Cargando…</div>;
  if (space.is_private && !isOwner) return <main className="grid min-h-screen place-items-center p-6 text-center"><div><LockKeyhole className="mx-auto mb-3 size-10 text-muted-foreground" /><h1 className="text-xl font-semibold">Espacio privado</h1><p className="mt-2 text-sm text-muted-foreground">Este espacio solo está disponible para su creador.</p><Button asChild variant="outline" className="mt-4"><Link to="/">Volver</Link></Button></div></main>;

  const selectSpaceLogo = async (file?: File) => {
    if (!file || !canEdit) return;
    if (!file.type.startsWith("image/")) { alert("Selecciona un archivo de imagen."); return; }
    if (file.size > 5 * 1024 * 1024) { alert("La imagen debe pesar 5 MB o menos."); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 96;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No se pudo procesar la imagen.");
      const scale = Math.max(96 / bitmap.width, 96 / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      context.drawImage(bitmap, (96 - width) / 2, (96 - height) / 2, width, height);
      bitmap.close();
      const logoUrl = canvas.toDataURL("image/webp", 0.8);
      if (logoUrl.length > 60000) throw new Error("No se pudo reducir la imagen lo suficiente. Prueba con otra imagen.");
      await writeMeta(id, "space-logo", { logo: logoUrl, by: name, at: new Date().toISOString() });
      try { localStorage.setItem(`depof:space-logo:${id}`, logoUrl); } catch { /* sin almacenamiento */ }
      setSpace((current) => current ? { ...current, logo_url: logoUrl } : current);
      void logActivity(id, name ?? "", "cambió el logo del espacio web");
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar el logo.");
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const add = async (folder: boolean) => {
    const p = prompt(folder ? "Nombre de la carpeta" : "Nombre del archivo (ej: hola.tsx)");
    const name = p?.trim().replace(/^\/+|\/+$/g, "");
    if (!name) return;
    if (name.includes("/")) { alert("Escribe solo el nombre. Para crear dentro de otra carpeta, primero entra en ella."); return; }
    if (storageFull) { setStorageFullOpen(true); return; }
    const path = currentFolderPath ? `${currentFolderPath}/${name}` : name;
    if (files.some((file) => file.path === path) || stagedOperations.some((item) => item.path === path && item.action !== "delete")) { alert("Ya existe una propuesta para esa ruta."); return; }
    stageSpaceOperations([{ action: "create", path, content: "", is_folder: folder }]);
    if (folder) setCurrentFolderPath(path);
  };
  const exportZip = () => {
    const entries = files.map((file) => ({ path: file.is_folder ? `${file.path}/` : file.path, content: file.content ?? "", isFolder: file.is_folder }));
    const blob = createZip(entries);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${space.name.replace(/[^a-z0-9-_]/gi, "-") || "espacio"}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const importFiles = async (selectedFiles?: FileList | null) => {
    if (!selectedFiles?.length) return;
    if (!canEdit) { alert("No tienes permiso para importar archivos en este espacio."); return; }
    setImporting(true);
    try {
      const known = new Map(files.map((item) => [item.path, item.is_folder]));
      const additions: { space_id: string; path: string; is_folder: boolean; content: string; version_initialized: boolean }[] = [];
      const folderRemap = new Map<string, string>();
      const uniquePath = (original: string) => {
        if (!known.has(original)) return original;
        const slash = original.lastIndexOf("/");
        const parent = slash >= 0 ? original.slice(0, slash + 1) : "";
        const filename = slash >= 0 ? original.slice(slash + 1) : original;
        const dot = filename.lastIndexOf(".");
        const stem = dot > 0 ? filename.slice(0, dot) : filename;
        const extension = dot > 0 ? filename.slice(dot) : "";
        let copy = 1;
        let candidate = "";
        do {
          candidate = `${parent}${stem} (copia ${copy++})${extension}`;
        } while (known.has(candidate));
        return candidate;
      };
      let duplicated = 0;
      let skipped = 0;
      const ensureFolder = (folderPath: string) => {
        const mapped = folderRemap.get(folderPath);
        if (mapped) return mapped;
        if (known.get(folderPath) === true) {
          folderRemap.set(folderPath, folderPath);
          return folderPath;
        }
        const path = uniquePath(folderPath);
        known.set(path, true);
        additions.push({ space_id: id, path, is_folder: true, content: "", version_initialized: false });
        if (path !== folderPath) duplicated++;
        folderRemap.set(folderPath, path);
        return path;
      };
      const decoder = new TextDecoder("utf-8", { fatal: true });
      for (const file of Array.from(selectedFiles)) {
        const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const original = relativePath.trim().replace(/^\/+|\/+$/g, "");
        const parts = original.split("/");
        if (!original || original.length > 180 || original.includes("\\") || parts.some((part) => !part || part === "." || part === "..")) { skipped++; continue; }
        let content: string;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (/\.(xlsx|xls|pdf)$/i.test(file.name)) {
            let binary = "";
            for (let offset = 0; offset < bytes.length; offset += 0x8000) {
              binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
            }
            const mime = /\.pdf$/i.test(file.name)
              ? "application/pdf"
              : /\.xls$/i.test(file.name)
              ? "application/vnd.ms-excel"
              : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            content = `data:${mime};base64,${btoa(binary)}`;
          } else {
            content = decoder.decode(bytes);
          }
        } catch {
          skipped++;
          continue;
        }
        let parent = "";
        for (const part of parts.slice(0, -1)) {
          const next = parent ? `${parent}/${part}` : part;
          parent = ensureFolder(next);
        }
        const fileName = parts[parts.length - 1];
        if (!fileName) { skipped++; continue; }
        const candidate = parent ? `${parent}/${fileName}` : fileName;
        const finalPath = uniquePath(candidate);
        if (finalPath !== candidate) duplicated++;
        known.set(finalPath, false);
        additions.push({ space_id: id, path: finalPath, is_folder: false, content, version_initialized: true });
      }
      const addedBytes = additions.reduce((sum, item) => sum + getContentSize(item.content), 0);
      if (!fitsInStorage(addedBytes)) return;
      if (!additions.length) {
        alert(skipped ? "No se importaron archivos. Los archivos binarios o las rutas no válidas se omitieron." : "No hay archivos para importar.");
        return;
      }
      stageSpaceOperations(additions.map((item) => ({ action: "create" as const, path: item.path, content: item.content, is_folder: item.is_folder })));
      alert(`Se prepararon ${additions.length} elementos. Pulsa «Publish Changes» para enviarlos a revisión.`);
      alert(`Importación completada: ${additions.filter((item) => !item.is_folder).length} archivos y ${additions.filter((item) => item.is_folder).length} carpetas.${duplicated ? ` Se conservaron ${duplicated} nombres repetidos con el sufijo (copia).` : ""}${skipped ? ` Se omitieron ${skipped} archivos binarios o rutas no válidas.` : ""}`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudieron importar los archivos.");
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };
  // Importar con GitHub: pone los archivos del repositorio en la raíz del espacio (sin pisar nada: los nombres
  // repetidos se guardan con «(copia)») y los prepara para «Publish Changes», igual que «Importar».
  // Prepara archivos importados (GitHub, .depof…) como cambios, sin pisar los que ya existen: los repetidos se guardan como «(copia N)».
  const stageImportedFiles = (entries: { path: string; content: string }[], activity: string, detail: string, emptyMessage = "No hay archivos para importar.") => {
    const known = new Map(files.map((item) => [item.path, item.is_folder]));
    const additions: { path: string; is_folder: boolean; content: string }[] = [];
    const folderRemap = new Map<string, string>();
    const uniquePath = (original: string) => {
      if (!known.has(original)) return original;
      const slash = original.lastIndexOf("/");
      const parent = slash >= 0 ? original.slice(0, slash + 1) : "";
      const filename = slash >= 0 ? original.slice(slash + 1) : original;
      const dot = filename.lastIndexOf(".");
      const stem = dot > 0 ? filename.slice(0, dot) : filename;
      const extension = dot > 0 ? filename.slice(dot) : "";
      let copy = 1;
      let candidate = "";
      do { candidate = `${parent}${stem} (copia ${copy++})${extension}`; } while (known.has(candidate));
      return candidate;
    };
    const ensureFolder = (folderPath: string) => {
      const mapped = folderRemap.get(folderPath);
      if (mapped) return mapped;
      if (known.get(folderPath) === true) { folderRemap.set(folderPath, folderPath); return folderPath; }
      const path = uniquePath(folderPath);
      known.set(path, true);
      additions.push({ path, is_folder: true, content: "" });
      folderRemap.set(folderPath, path);
      return path;
    };
    for (const entry of entries) {
      const parts = entry.path.split("/");
      if (!entry.path || isMetaPath(entry.path) || parts.some((part) => !part || part === "." || part === "..")) continue;
      let parent = "";
      for (const part of parts.slice(0, -1)) parent = ensureFolder(parent ? `${parent}/${part}` : part);
      const candidate = parent ? `${parent}/${parts[parts.length - 1]}` : parts[parts.length - 1] ?? "";
      const finalPath = uniquePath(candidate);
      known.set(finalPath, false);
      additions.push({ path: finalPath, is_folder: false, content: entry.content });
    }
    if (!additions.length) throw new Error(emptyMessage);
    const addedBytes = additions.reduce((sum, item) => sum + getContentSize(item.content), 0);
    if (!fitsInStorage(addedBytes)) throw new Error("No hay espacio suficiente en tu almacenamiento para estos archivos.");
    stageSpaceOperations(additions.map((item) => ({ action: "create" as const, path: item.path, content: item.content, is_folder: item.is_folder })));
    void logActivity(id, name ?? "", activity, undefined, detail);
    return additions.filter((item) => !item.is_folder).map((item) => item.path);
  };
  const importGithubFiles = async (result: GithubImportResult) => {
    if (!canEdit) throw new Error("No tienes permiso para importar archivos en este espacio.");
    stageImportedFiles(result.files, "importó un repositorio de GitHub", `${result.repo}@${result.branch}`);
  };
  // Importar .depof: añade el archivo al espacio y, si se pide, también saca los archivos que guarda dentro.
  const importDepofFile = (fileName: string, content: string, innerFiles: { path: string; content: string }[]) => {
    if (!canEdit) throw new Error("No tienes permiso para importar archivos en este espacio.");
    return stageImportedFiles([{ path: fileName, content }, ...innerFiles], "importó un archivo .depof", fileName);
  };
  const applyTemplate = (templateFiles: TemplateFiles, template: { name: string }) => {
    if (!canEdit) throw new Error("No tienes permiso para editar este espacio.");
    const operations: PendingSpaceOperation[] = Object.entries(templateFiles).map(([path, content]) => {
      const existing = files.find((file) => file.path === path);
      if (existing?.is_folder) throw new Error(`Ya hay una carpeta llamada ${path}.`);
      return existing ? { action: "update" as const, path, content } : { action: "create" as const, path, content, is_folder: false };
    });
    stageSpaceOperations(operations);
    void logActivity(id, name ?? "", "usó una plantilla", undefined, template.name);
  };
  // Assets: lo guardado en public/assets más lo preparado (falta «Publish Changes»), sin lo marcado para borrar.
  const spaceAssets: SpaceAsset[] = (() => {
    const staged = new Map(stagedOperations.map((op) => [op.path, op]));
    const list: SpaceAsset[] = files
      .filter((f) => !f.is_folder && f.path.startsWith("public/assets/") && staged.get(f.path)?.action !== "delete")
      .map((f) => {
        const op = staged.get(f.path);
        return { path: f.path, content: op && op.action !== "delete" && typeof op.content === "string" ? op.content : f.content ?? "", pending: !!op };
      });
    const saved = new Set(list.map((a) => a.path));
    for (const op of stagedOperations) {
      if (op.action === "delete" || !op.path.startsWith("public/assets/") || saved.has(op.path) || (op as { is_folder?: boolean }).is_folder) continue;
      list.push({ path: op.path, content: typeof op.content === "string" ? op.content : "", pending: true });
    }
    return list.sort((a, b) => a.path.localeCompare(b.path));
  })();
  const deleteAsset = (path: string) => {
    if (!canEdit) return;
    stageSpaceOperations([{ action: "delete", path }]);
  };
  const confirmUploadImage = async (file: File) => {
    setPickedImage(null);
    const path = await attachImage(file, true);
    if (path) { setHighlightAsset(path); setAssetsOpen(true); }
  };
  const attachImage = async (file?: File, quiet = false): Promise<string | null> => {
    if (!file || !canEdit) return null;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const allowedTypes = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/svg+xml"];
    const fallbackTypes: Record<string, string> = {
      png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
      gif: "image/gif", avif: "image/avif", svg: "image/svg+xml",
    };
    const mime = allowedTypes.includes(file.type.toLowerCase()) ? file.type.toLowerCase() : fallbackTypes[extension];
    if (!mime || !allowedTypes.includes(mime)) {
      alert("Formato no admitido. Usa PNG, JPG, WebP, GIF, AVIF o SVG.");
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("La imagen debe pesar 5 MB o menos.");
      return null;
    }
    setUploadingAsset(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const content = `data:${mime};base64,${btoa(binary)}`;
      const originalName = file.name.normalize("NFKC").split(/[\\/]/).pop() ?? "imagen";
      const safeName = originalName.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^\.+/, "").slice(0, 140)
        || `imagen.${extension || "png"}`;
      const known = new Set(files.map((item) => item.path));
      let path = `public/assets/${safeName}`;
      if (known.has(path)) {
        const dot = safeName.lastIndexOf(".");
        const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
        const ext = dot > 0 ? safeName.slice(dot) : "";
        let copy = 1;
        while (known.has(`public/assets/${stem} (copia ${copy})${ext}`)) copy++;
        path = `public/assets/${stem} (copia ${copy})${ext}`;
      }
      const folderRows = ["public", "public/assets"]
        .filter((folderPath) => !known.has(folderPath))
        .map((folderPath) => ({
          space_id: id, path: folderPath, is_folder: true, content: "", version_initialized: false,
        }));
      const additions = [
        ...folderRows,
        { space_id: id, path, is_folder: false, content, version_initialized: true },
      ];
      const addedBytes = additions.reduce((sum, item) => sum + getContentSize(item.content), 0);
      if (!fitsInStorage(addedBytes)) return null;
      stageSpaceOperations(additions.map((item) => ({ action: "create" as const, path: item.path, content: item.content, is_folder: item.is_folder })));
      if (!quiet) {
        alert(`Imagen preparada en ${path}. Pulsa «Publish Changes» para enviarla a revisión.`);
        alert(`Imagen guardada en ${path}. Úsala en tu web con: <img src="/assets/${path.split("/").pop()}" alt="Imagen">`);
      }
      return path;
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar la imagen.");
    } finally {
      setUploadingAsset(false);
      if (assetInputRef.current) assetInputRef.current.value = "";
    }
    return null;
  };

  const attachAudio = async (file?: File) => {
    if (!file || !canEdit) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const audioTypes: Record<string, string> = {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      ogg: "audio/ogg",
      m4a: "audio/mp4",
    };
    const mime = audioTypes[extension];
    if (!mime) {
      alert("Formato no admitido. Usa MP3, WAV, OGG o M4A.");
      return;
    }
    setUploadingAudio(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const content = `data:${mime};base64,${btoa(binary)}`;
      const originalName = file.name.normalize("NFKC").split(/[\\/]/).pop() ?? `audio.${extension}`;
      const safeName = originalName.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^\.+/, "").slice(0, 140)
        || `audio.${extension}`;
      const known = new Set(files.map((item) => item.path));
      let path = `public/assets/${safeName}`;
      if (known.has(path)) {
        const dot = safeName.lastIndexOf(".");
        const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
        const ext = dot > 0 ? safeName.slice(dot) : "";
        let copy = 1;
        while (known.has(`public/assets/${stem} (copia ${copy})${ext}`)) copy++;
        path = `public/assets/${stem} (copia ${copy})${ext}`;
      }
      const folderRows = ["public", "public/assets"]
        .filter((folderPath) => !known.has(folderPath))
        .map((folderPath) => ({
          space_id: id, path: folderPath, is_folder: true, content: "", version_initialized: false,
        }));
      const additions = [
        ...folderRows,
        { space_id: id, path, is_folder: false, content, version_initialized: true },
      ];
      const addedBytes = additions.reduce((sum, item) => sum + getContentSize(item.content), 0);
      if (!fitsInStorage(addedBytes)) return;
      stageSpaceOperations(additions.map((item) => ({ action: "create" as const, path: item.path, content: item.content, is_folder: item.is_folder })));
      alert(`Audio preparado en ${path}. Pulsa «Publish Changes» para enviarlo a revisión.`);
      alert(`Audio guardado en ${path}. Úsalo en tu web con: <audio controls src="/assets/${path.split("/").pop()}"></audio>`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar el audio.");
    } finally {
      setUploadingAudio(false);
      if (audioInputRef.current) audioInputRef.current.value = "";
    }
  };

  const attachVideo = async (file?: File) => {
    if (!file || !canEdit) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const videoTypes: Record<string, string> = {
      mp4: "video/mp4",
      webm: "video/webm",
      ogv: "video/ogg",
      mov: "video/quicktime",
    };
    const mime = videoTypes[extension];
    if (!mime) {
      alert("Formato no admitido. Usa MP4, WebM, OGV u MOV.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      alert("El vídeo debe pesar 50 MB o menos.");
      return;
    }
    setUploadingVideo(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const content = `data:${mime};base64,${btoa(binary)}`;
      const originalName = file.name.normalize("NFKC").split(/[\\/]/).pop() ?? `video.${extension}`;
      const safeName = originalName.replace(/[^\\p{L}\\p{N}._-]+/gu, "-").replace(/^\\.+/, "").slice(0, 140)
        || `video.${extension}`;
      const known = new Set(files.map((item) => item.path));
      let path = `public/assets/${safeName}`;
      if (known.has(path)) {
        const dot = safeName.lastIndexOf(".");
        const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
        const ext = dot > 0 ? safeName.slice(dot) : "";
        let copy = 1;
        while (known.has(`public/assets/${stem} (copia ${copy})${ext}`)) copy++;
        path = `public/assets/${stem} (copia ${copy})${ext}`;
      }
      const folderRows = ["public", "public/assets"]
        .filter((folderPath) => !known.has(folderPath))
        .map((folderPath) => ({
          space_id: id, path: folderPath, is_folder: true, content: "", version_initialized: false,
        }));
      const additions = [
        ...folderRows,
        { space_id: id, path, is_folder: false, content, version_initialized: true },
      ];
      const addedBytes = additions.reduce((sum, item) => sum + getContentSize(item.content), 0);
      if (!fitsInStorage(addedBytes)) return;
      stageSpaceOperations(additions.map((item) => ({ action: "create" as const, path: item.path, content: item.content, is_folder: item.is_folder })));
      alert(`Vídeo preparado en ${path}. Pulsa «Publish Changes» para enviarlo a revisión.`);
      alert(`Vídeo guardado en ${path}. Úsalo en tu web con: <video controls playsinline src="/assets/${path.split("/").pop()}"></video>`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo guardar el vídeo.");
    } finally {
      setUploadingVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  };

  const clearFile = async () => {
    if (!current || !canEdit || !draft) return;
    if (!confirm(`¿Eliminar todo el código de "${current.path}"? El archivo seguirá existiendo y el contenido anterior quedará en el historial.`)) return;
    stageSpaceOperations([{ action: "update", path: current.path, content: "" }]);
    setDraft("");
  };

  const saveFile = async () => {
    if (!current) return;
    if (!fitsInStorage(getContentSize(draft) - getContentSize(current.content))) return;
    stageSpaceOperations([{ action: "update", path: current.path, content: draft }]);
  };
  const restoreVersion = async (version: FileVersion) => {
    if (!current || !canEdit) return;
    if (!fitsInStorage(getContentSize(version.content) - getContentSize(current.content))) return;
    if (!confirm("¿Restaurar esta versión? El contenido actual se conservará en el historial.")) return;
    stageSpaceOperations([{ action: "update", path: current.path, content: version.content }]);
    setDraft(version.content);
    setHistoryOpen(false);
  };
  const applyAiChanges = async (changes: AgentFileChange[]) => {
    if (!canEdit) throw new Error("No tienes permiso para editar este espacio.");
    if (!changes.length || changes.length > 8) throw new Error("La propuesta contiene una cantidad de cambios no válida.");
    const prepared = changes.map((change) => {
      const path = change.path.trim().replace(/^\/+|\/+$/g, "");
      const parts = path.split("/");
      if (!path || path.length > 180 || path.includes("\\") || parts.some((part) => !part || part === "." || part === "..")) {
        throw new Error("La propuesta contiene una ruta no válida.");
      }
      const existing = files.find((file) => file.path === path);
      if (change.action === "update" && (!existing || existing.is_folder)) {
        throw new Error(`No existe el archivo que Depof AI intentó editar: ${path}`);
      }
      if (change.action === "create" && existing) {
        throw new Error(`El archivo ${path} ya existe. No se sobrescribió.`);
      }
      if (change.action === "delete" && !existing) {
        throw new Error(`No existe la ruta que Depof AI intentó eliminar: ${path}`);
      }
      if (change.action === "create" && parts.length > 1) {
        const parent = parts.slice(0, -1).join("/");
        if (!files.some((file) => file.path === parent && file.is_folder)) {
          throw new Error(`No existe la carpeta de destino: ${parent}`);
        }
      }
      return { ...change, path, existing };
    });
    const addedBytes = prepared.reduce((total, change) => change.action === "delete" ? total : total + getContentSize(change.content) - getContentSize(change.existing?.content), 0);
    if (!fitsInStorage(addedBytes)) throw new Error("Uy, el espacio se llenó. Limpia los archivos para poder añadir más código.");
    setStagedByAi(true);
    stageSpaceOperations(prepared.map((change) => change.action === "delete" ? { action: "delete" as const, path: change.path } : { action: change.action, path: change.path, content: change.content }));
    return;
  };
  const togglePrivate = async (file: FileRow) => {
    if (!isOwner || space?.is_private || privacyBusy) return;
    const next = !privateItems.some((p) => p.path === file.path);
    setPrivacyBusy(file.path);
    try {
      await setFilePrivate(id, file.path, file.is_folder, next);
      setPrivateItems(await loadPrivateItems(id));
      const what = file.is_folder ? "La carpeta" : "El archivo";
      showTopNotice(next ? `🔒 ${what} «${displayName(file)}» ahora es privado. Solo tú puedes abrirlo y cambiarlo.` : `🔓 ${what} «${displayName(file)}» vuelve a ser visible para todos.`);
    } catch (e) { showTopNotice(e instanceof Error ? e.message : "No se pudo cambiar la privacidad."); }
    finally { setPrivacyBusy(null); }
  };
  const rename = (file: FileRow) => {
    if (!canEdit) return;
    const originalName = file.path.split("/").pop() || file.path;
    const next = prompt(`Nuevo nombre para ${originalName}`, displayName(file));
    if (next === null) return;
    const nextName = next.trim();
    if (!nextName || nextName.includes("/") || nextName.includes("\\")) {
      alert("Escribe un nombre válido, sin barras.");
      return;
    }
    const parent = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
    const duplicate = files.some((other) => other.id !== file.id && (other.path.includes("/") ? other.path.slice(0, other.path.lastIndexOf("/")) : "") === parent && displayName(other).toLowerCase() === nextName.toLowerCase());
    if (duplicate) {
      alert("Ya existe un archivo o carpeta con ese nombre en esta carpeta.");
      return;
    }
    setRenamedNames((current) => {
      const updated = { ...current };
      if (nextName === originalName) delete updated[file.id];
      else updated[file.id] = nextName;
      return updated;
    });
  };
  const duplicateFile = async (file: FileRow) => {
    if (!canEdit || file.is_folder) return;
    const slash = file.path.lastIndexOf("/");
    const parent = slash >= 0 ? file.path.slice(0, slash + 1) : "";
    const filename = slash >= 0 ? file.path.slice(slash + 1) : file.path;
    const dot = filename.lastIndexOf(".");
    const stem = dot > 0 ? filename.slice(0, dot) : filename;
    const extension = dot > 0 ? filename.slice(dot) : "";
    let copy = 1;
    let path = "";
    do {
      const suffix = ` (copia ${copy++})`;
      const maxStemLength = 180 - parent.length - suffix.length - extension.length;
      if (maxStemLength < 1) {
        alert("La ruta es demasiado larga para duplicar este archivo.");
        return;
      }
      path = `${parent}${stem.slice(0, maxStemLength)}${suffix}${extension}`;
    } while (files.some((other) => other.path === path));
    if (!fitsInStorage(getContentSize(file.content))) return;
    stageSpaceOperations([{ action: "create", path, content: file.content ?? "", is_folder: false }]);
    if (slash >= 0) setCurrentFolderPath(file.path.slice(0, slash));
  };
  const del = async (f: FileRow) => {
    const descendants = f.is_folder ? files.filter((item) => item.path.startsWith(`${f.path}/`)) : [];
    const toDelete = [f, ...descendants];
    const message = f.is_folder
      ? `¿Borrar la carpeta ${f.path} y sus ${descendants.length} elementos?`
      : `¿Borrar ${f.path}?`;
    if (!confirm(message)) return;
    stageSpaceOperations([{ action: "delete", path: f.path }]);
    if (currentId && toDelete.some((item) => item.id === currentId)) setCurrentId(null);
    if (currentFolderPath === f.path || currentFolderPath.startsWith(`${f.path}/`)) setCurrentFolderPath(f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "");
  };
  // Solo el propietario puede quitar colaboradores. Al quitarlo, esa persona vuelve a modo lectura y ve el botón «Unir».
  const removeCollaborator = async (m: Member) => {
    if (!isOwner) return;
    if (!confirm(`¿Quitar a ${m.user_name} de los colaboradores? Volverá a modo lectura.`)) return;
    const { error } = await supabase.from("members").delete().eq("id", m.id).eq("space_id", id);
    if (error) { alert("No se pudo quitar al colaborador. Inténtalo de nuevo."); return; }
    await load();
  };
  const join = async () => { await supabase.from("members").insert({ space_id: id, user_name: name }); await load(); };
  const toggleCommitRenaming = async () => {
    if (!canEdit || renamerBusy || space.is_private) return;
    const next = !noAiRename;
    setRenamerBusy(true);
    try {
      await writeMeta(id, "renombrador", { noRename: next, updatedAt: new Date().toISOString(), updatedBy: name ?? "" });
      setNoAiRename(next);
      setRenamerNotice(next ? "Renombrado por IA desactivado" : "Renombrado por IA activado");
      window.setTimeout(() => setRenamerNotice(""), 5000);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo cambiar la opción de renombrado.");
    } finally { setRenamerBusy(false); }
  };
  const toggleAuth = async () => {
    if (!canEdit || authBusy) return;
    setAuthBusy(true);
    try { setAuthOn(await setAuthEnabled(id, !authOn)); }
    catch (e) { alert(`No se pudo cambiar depof.auth: ${(e as Error).message}`); }
    finally { setAuthBusy(false); }
  };
  // «Nuevo Espacio»: deja este mismo espacio como recién creado (borra todos sus archivos).
  const resetWholeSpace = async () => {
    if (!isOwner || !space || resettingSpace) return;
    if (!window.confirm(`¿Reiniciar «${space.name}» como un espacio nuevo?\n\nSe borrarán TODOS sus archivos y carpetas y empezará desde cero con index.html, readme.md y la carpeta save. No se puede deshacer.`)) return;
    setResettingSpace(true);
    try {
      const keep = new Set([".depof", ".depof/plan.json", ".depof/oculto.json"]);
      const deletable = files.filter((file) => !keep.has(file.path)).sort((a, b) => a.path.length - b.path.length);
      const deleteRoots = deletable.filter((file) => !deletable.some((parent) => parent.is_folder && file.path.startsWith(parent.path + "/")));
      stageSpaceOperations([
        ...deleteRoots.map((file) => ({ action: "delete" as const, path: file.path })),
        { action: "create" as const, path: "index.html", content: "<h1>Hola desde " + space.name + "</h1>\\n<p>Edita este archivo.</p>", is_folder: false },
        { action: "create" as const, path: "readme.md", content: STARTER_README, is_folder: false },
        { action: "create" as const, path: "save", content: "", is_folder: true },
      ]);
      setCurrentId(null); setCurrentFolderPath("");
      void logActivity(id, name ?? "", "preparó el reinicio del espacio para revisión", "");
      await load();
    } catch (error) {
      alert("No se pudo reiniciar el espacio: " + (error instanceof Error ? error.message : "Error desconocido."));
      await load();
    } finally { setResettingSpace(false); }
  };
  const decide = async (m: Member, ok: boolean) => { if (ok) await supabase.from("members").update({ status: "approved" }).eq("id", m.id); else await supabase.from("members").delete().eq("id", m.id); await load(); };

  return (
    <div className={`depof-space-ui flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground${leavingSpace ? " depof-space-leaving" : ""}`}>
      {topNotice && <div key={topNotice.id} role="status" aria-live="polite" className={`fixed left-1/2 top-3 z-[60] max-w-[92vw] -translate-x-1/2 rounded-lg border px-4 py-2 text-sm font-medium shadow-lg ${topNotice.success ? "border-primary bg-primary text-primary-foreground" : "depof-private-notice bg-background"}`}>{topNotice.text}</div>}
      <TestRunnerDialog open={testsOpen} onClose={() => setTestsOpen(false)} onPassed={() => { if (window.confirm("Las pruebas pasaron correctamente. ¿Quieres abrir Publicar ahora?")) { setTestsOpen(false); setPublishOpen(true); } }} files={previewFiles.filter((f) => !f.is_folder).map((f) => ({ path: f.path, content: f.content ?? "" }))} preview={preview} buildYml={files.find((f) => /(^|\/)build\.ya?ml$/i.test(f.path))?.path ?? null} />
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-1.5 sm:px-4">
        <Link to="/" className="text-xl text-primary"><DepofLogo /></Link>
        <Button asChild variant="outline" size="sm"><Link to="/" onClick={(event) => { event.preventDefault(); if (leavingSpace) return; setLeavingSpace(true); window.setTimeout(() => navigate({ to: "/" }), 200); }}>Salir</Link></Button>
        {isOwner && !secretSaved && <Button variant="outline" size="sm" onClick={() => setSecretsOpen(true)} aria-label="Secrets"><KeyRound /><span className="hidden sm:inline">Secrets</span></Button>}
        {isOwner && <Button variant="outline" size="sm" onClick={async () => { setProxyDialogOpen(true); setLoadingProxyKeys(true); setProxyLoadError(""); setProxyKeys([]); try { const { data: sessionData } = await authClient.auth.getSession(); const accessToken = sessionData.session?.access_token; if (!accessToken) throw new Error("Inicia sesión para consultar las API Keys."); const result = await getProxyKeys({ data: { spaceId: id, owner: name ?? "", accessToken } }); if (result.error) { setProxyLoadError(result.error); } else { setProxyKeys(result.names); } } catch { setProxyLoadError("Ocurrió un error al consultar las API Keys guardadas."); } finally { setLoadingProxyKeys(false); } }} title="Ver los proxys guardados y revocarlos individualmente" aria-label="Ver proxys y revocar proxys"><Unplug className="size-4" /><span>Ver Proxys y revocar proxys</span></Button>}
        <span className="flex min-w-0 flex-1 items-center gap-1 truncate text-sm" title={`${space.owner_name} / ${space.name}`}><span className="truncate text-muted-foreground">{space.owner_name}</span><span className="text-muted-foreground">/</span><span className="truncate font-semibold">{space.name}</span></span>
        {activeBranch && <BranchSelector compact spaceId={id} userName={name ?? ""} ownerName={space.owner_name} isOwner={isOwner} canEdit={canEdit} branches={branches} activeId={activeBranch.id} pendingChanges={stagedOperations.length} onSwitch={switchBranch} onBringToMain={bringBranchToMain} />}
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${space.is_private ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"}`}>{space.is_private ? <><Lock className="size-3" />Privado</> : "Público"}</span>
        <Button type="button" variant="outline" size="sm" className={`shrink-0 ${noAiRename ? "border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400" : "border-red-600 bg-red-600/10 text-red-700 dark:text-red-400"}`} disabled={!canEdit || renamerBusy || space.is_private} onClick={() => void toggleCommitRenaming()} title={space.is_private ? "Los espacios privados nunca se renombran con IA" : noAiRename ? "Renombrado por IA desactivado; toca para activarlo" : "Renombrado por IA activado; toca para desactivarlo"} aria-label="No renombrar por IA" aria-pressed={noAiRename}><Sparkles className="size-4 depof-auto-icon" /><span>No renombrar por IA: {noAiRename ? "Activado" : "Desactivado"}</span></Button>
        {renamerNotice && <span role="status" className="shrink-0 text-xs text-muted-foreground">{renamerNotice}</span>}
        {isOwner && <Button type="button" variant="outline" size="icon" className="size-8 shrink-0" title={space.is_private ? "Hacer público" : "Hacer privado"} aria-label={space.is_private ? "Hacer público" : "Hacer privado"} onClick={async () => { const next = !space.is_private; const { error } = await supabase.from("spaces").update({ is_private: next }).eq("id", id).eq("owner_name", space.owner_name); if (error) { alert("No se pudo cambiar la privacidad: " + error.message); return; } setSpace((current) => current ? { ...current, is_private: next } : current); }}><LockKeyhole className={space.is_private ? "size-4" : "size-4 opacity-40"} /></Button>}

        {isOwner && <Button type="button" variant="outline" size="sm" className="group shrink-0 border-primary/40" onClick={() => setVideoOpen(true)} title="Generar Un vídeo con Depof AI" aria-label="Generar Un vídeo"><DepofVideoIcon className="size-4" /><span className="hidden sm:inline">Generar Un vídeo</span></Button>}
        {isOwner && hasVideos && <Button type="button" variant="outline" size="sm" className="group depof-video-item shrink-0" onClick={() => setVideosOpen(true)} title="Gestionar los vídeos de «Depof Vídeo»" aria-label="Gestionar los vídeos"><ManageVideosIcon className="size-4" /><span className="hidden sm:inline">Gestionar los vídeos</span></Button>}
        {isOwner && <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={resettingSpace} onClick={() => void resetWholeSpace()} title="Reiniciar este espacio desde cero" aria-label="Nuevo Espacio">{resettingSpace ? <Loader2 className="size-4 animate-spin" /> : <Boxes className="size-4" />}<span className="hidden sm:inline">Nuevo Espacio</span></Button>}
        <button type="button" onClick={() => setVersionOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-primary hover:bg-primary/10" title="Ver información de la versión de esta web">
          <span>Versión</span><span>{Number(space.web_version ?? 1).toFixed(2)}</span>
        </button>
        {canEdit && <>
          <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => void selectSpaceLogo(event.target.files?.[0])} />
          {space.logo_url ? (
            <button type="button" onClick={() => logoInputRef.current?.click()} className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md" title="Cambiar logo de espacio web" aria-label="Cambiar logo de espacio web">
              <img src={space.logo_url} alt="Logo del espacio web" className="size-7 rounded object-cover" />
            </button>
          ) : (
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => logoInputRef.current?.click()} aria-label="Logo de espacio web"><ImageIcon className="size-4" /><span className="hidden sm:inline">Logo de espacio web</span></Button>
          )}
        </> }
        <button type="button" onClick={() => { if (storageFull) setStorageFullOpen(true); }} className={`hidden shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium tabular-nums sm:inline-flex ${storageFull ? "border-destructive bg-destructive/10 text-destructive" : "bg-muted"}`} title={`Almacenamiento compartido de la cuenta: ${formatFileSize(usedBytes)} usados de ${formatFileSize(storageLimitBytes)} · quedan ${formatFileSize(remainingBytes)}`} aria-label={`Almacenamiento: ${formatFileSize(usedBytes)} de ${formatFileSize(storageLimitBytes)}`}>
          <HardDrive className={`size-4 ${storageFull ? "" : "text-primary"}`} />
          <span>{formatFileSize(usedBytes)} / {formatFileSize(storageLimitBytes)}</span>
          <span className="h-1.5 w-12 overflow-hidden rounded-full bg-background" aria-hidden="true"><span className={`block h-full ${storageFull ? "bg-destructive" : usedPercent > 80 ? "bg-orange-500" : "bg-primary"}`} style={{ width: `${Math.max(usedPercent, usedBytes > 0 ? 2 : 0)}%` }} /></span>
        </button>
        {space.domain && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-muted px-2 py-1 text-xs font-medium tabular-nums" title={`Visitas de /p/${space.domain}: ${visits?.today ?? 0} hoy · ${visits?.total ?? 0} en total`} aria-label={`Visitas de la web publicada: ${visits?.total ?? 0}`}>
            <BarChart3 className="size-4 text-primary" />
            <span>{visits === null ? "…" : visits.total} visitas</span>
            <span className="h-1.5 w-10 overflow-hidden rounded-full bg-background" title="La barra representa el total de visitas: 100 visitas llenan la barra." aria-hidden="true"><span className="block h-full bg-primary" style={{ width: `${visits && visits.total > 0 ? Math.min(100, visits.total) : 0}%` }} /></span>
            {visits && visits.today > 0 && <span className="text-muted-foreground">+{visits.today} hoy</span>}
          </span>
        )}
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs font-medium tabular-nums" title="Créditos compartidos de este espacio"><Coins className="size-4 text-primary" />{creditBalance === null ? "…" : creditBalance}</span>
        <div onWheel={(event) => { if (window.matchMedia("(min-width: 768px)").matches && Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY; }} className="depof-space-ui depof-space-toolbar ml-auto flex w-full min-w-0 shrink-0 touch-pan-x items-center justify-start gap-1 overflow-x-auto overscroll-x-contain whitespace-nowrap md:overflow-x-scroll md:[scrollbar-width:thin] md:[&::-webkit-scrollbar]:h-2 md:[&::-webkit-scrollbar-thumb]:rounded-full md:[&::-webkit-scrollbar-thumb]:bg-border"><span className="hidden items-center gap-1 px-1 text-sm sm:flex"><AiAvatar name={name} />{name}</span>
          <LiveAvatars peers={live.peers} connected={live.connected} />
          <ShareButton onClick={() => setShareOpen(true)} />
          {canEdit && <TemplatesButton onClick={() => setTemplatesOpen(true)} />}
          {canEdit && <>
            <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => { const picked = event.target.files?.[0]; if (picked) setPickedImage(picked); event.target.value = ""; }} />
            <UploadImageButton busy={uploadingAsset} onClick={() => galleryInputRef.current?.click()} />
          </>}
          <AssetsButton count={spaceAssets.length} onClick={() => { setHighlightAsset(null); setAssetsOpen(true); }} />
          {isOwner && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setRolesListOpen(true)} title="Roles y permisos de tus colaboradores" aria-label="Roles"><Tag className="size-4 text-primary" /><span className="hidden sm:inline">Roles</span></Button>}
          {canEdit && <>
            <input ref={importInputRef} type="file" multiple className="hidden" onChange={(event) => void importFiles(event.target.files)} />
            <Button variant="outline" size="sm" className="group shrink-0" disabled={importing} onClick={() => importInputRef.current?.click()} aria-label="Importar archivos"><Upload className="depof-import-icon" /><span className="hidden sm:inline">{importing ? "Importando…" : "Importar"}</span></Button>
            <ImportDepofButton onClick={() => setImportDepofOpen(true)} />
            <Button variant="outline" size="sm" className="group shrink-0" onClick={() => setGodTool("github-import")} title="Vincula tu cuenta de GitHub y trae todos los archivos de un repositorio" aria-label="Importar con GitHub"><Github className="depof-github-icon" /><span className="hidden sm:inline">Importar con GitHub</span></Button>
            <Button variant="outline" size="sm" className="group shrink-0" onClick={() => setImportUrlOpen(true)} title="Importar archivos de una web por su URL" aria-label="Importar archivos por URL"><Link2 className="depof-url-icon" /><span className="hidden sm:inline">Importar archivos por URL</span></Button>
          </>}
          <Button variant="outline" size="sm" className="group shrink-0" onClick={() => setDepofBrowserOpen("")} title="Depof Browser: busca las webs publicadas en Depof" aria-label="Depof Browser"><DepofBrowserIcon className="depof-browser-orbit-icon size-4 text-primary" /><span className="hidden sm:inline">Depof Browser</span></Button>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setReportUsersOpen(true)}><Flag className="size-4" /><span className="hidden sm:inline">Reportar usuarios</span></Button>
          {canExport && <Button variant="outline" size="sm" className="shrink-0" onClick={exportZip} aria-label="Exportar ZIP"><Download /><span className="hidden sm:inline">Exportar ZIP</span></Button>}
          {canExport && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("github")} title="Crea un repositorio en tu cuenta de GitHub con todos los archivos" aria-label="Exportar a GitHub"><Github /><span className="hidden sm:inline">Exportar GitHub</span></Button>}
          {canEdit && <>{canPublish && <><Button variant="secondary" size="sm" className="shrink-0" onClick={() => setPublishOpen(true)} aria-label="Publicar"><Globe /><span className="hidden sm:inline">Publicar</span></Button>
            <Button variant="outline" size="sm" className="group shrink-0" onClick={() => setPublishBrowserOpen(true)} title="Publica tu web en Depof Browser con dominio .depof, logo y SEO" aria-label="Publicar a Depof Browser"><DepofBrowserIcon className="depof-browser-publish-icon size-4 text-primary" /><span className="hidden sm:inline">Publicar a Depof Browser</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setPublishGithubOpen(true)} aria-label="Publicar con servidor"><Github /><span className="hidden sm:inline">Publicar con servidor</span></Button>
            
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setPublishNetlifyOpen(true)} aria-label="Publicar en Netlify"><CloudUpload /><span className="hidden sm:inline">Netlify</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setAppOpen(true)} title="Descargar como app" aria-label="App"><AppWindow /><span className="hidden sm:inline">App</span></Button></>}
            <DesignerButton spaceId={id} preview={preview} />
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setDesignOpen(true)} title="Depof Design: más de 900.000 secciones, temas, interfaces, bloques, iconos y textos" aria-label="Depof Design"><Palette className="size-4 text-primary" /><span className="hidden sm:inline">Depof Design</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setSeoOpen(true)} title="SEO: nombre, descripción e imágenes de tu web" aria-label="SEO"><SearchCheck /><span className="hidden sm:inline">SEO</span></Button>
            {isOwner && <Button variant={panelCompatibility ? "secondary" : "outline"} size="sm" className="shrink-0" disabled={panelCompatibilityBusy} onClick={async () => { const enabled = !panelCompatibility; setPanelCompatibilityBusy(true); try { await writeMeta(id, "panel-compat", { enabled }); setPanelCompatibility(enabled); } catch (e) { alert(e instanceof Error ? e.message : "No se pudo guardar la compatibilidad con paneles."); } finally { setPanelCompatibilityBusy(false); } }} title="Activar o desactivar la compatibilidad con paneles" aria-pressed={panelCompatibility}><PanelsTopLeft /><span className="hidden sm:inline">{panelCompatibility ? "Paneles activados" : "Paneles desactivados"}</span></Button>}
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setIndexOpen(true)} title="Indexea: pide que Google muestre tu web publicada" aria-label="Indexea"><Radar /><span className="hidden sm:inline">Indexea</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("theme")} title="Temas globales: colores y fuentes de toda la web en un solo lugar" aria-label="Temas"><Paintbrush className="size-4 text-pink-500" /><span className="hidden sm:inline">Temas</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("i18n")} title="Multidioma: tu web en varios idiomas con selector" aria-label="Multidioma"><Languages className="size-4 text-emerald-500" /><span className="hidden sm:inline">Multidioma</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("search")} title="Buscador: búsqueda instantánea en toda tu web" aria-label="Buscador"><TextSearch className="size-4 text-violet-500" /><span className="hidden sm:inline">Buscador</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("a11y")} title="Accesibilidad: texto grande, contraste y lectura en voz alta para tus visitantes" aria-label="Accesibilidad"><Accessibility className="size-4 text-blue-500" /><span className="hidden sm:inline">Accesibilidad</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("images")} title="Optimizador de imágenes: tu web carga más rápido" aria-label="Optimizar imágenes"><ImageDown className="size-4 text-sky-500" /><span className="hidden sm:inline">Optimizar imágenes</span></Button>
            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setWatermarkOpen(true)} title="Marca de agua de tu web" aria-label="Marca de agua"><Stamp /><span className="hidden sm:inline">Marca de agua</span></Button>
            {isOwner && <Button variant={passwordOn ? "default" : "outline"} size="sm" className={`shrink-0 ${passwordOn ? "bg-green-600 text-white hover:bg-green-700" : ""}`} onClick={() => setPasswordOpen(true)} title={passwordOn ? "Tu web publicada pide contraseña" : "Poner contraseña a la web publicada"} aria-label="Contraseña de web"><LockKeyhole /><span className="hidden sm:inline">Contraseña de web</span></Button>}
            <Button variant={authOn ? "default" : "outline"} size="icon" className={`shrink-0 ${authOn ? "bg-green-600 text-white hover:bg-green-700" : ""}`} disabled={authBusy} onClick={() => void toggleAuth()} title={authOn ? "depof.auth activado en la web publicada (toca para desactivar)" : "Activar depof.auth en la web publicada"} aria-label={authOn ? "Desactivar depof.auth" : "Activar depof.auth"} aria-pressed={authOn}>{authOn ? <ShieldCheck /> : <ShieldOff />}</Button></>}
          <Button variant="outline" size="icon" className="shrink-0" onClick={() => { if (current && !current.is_folder) setInfoFile(current); }} disabled={!current || current.is_folder} title="Información del archivo seleccionado" aria-label="Información del archivo seleccionado"><Info /></Button>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setInspectorOpen(true)} title="Depof Inspector: busca errores reales en tu web" aria-label="Depof Inspector"><Flame className="size-4 text-orange-500" /><span className="hidden sm:inline">Depof Inspector</span></Button>
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("tests")} title="Depof Tests: graba pruebas de tu web y repítelas solas" aria-label="Depof Tests"><ListChecks className="size-4 text-green-500" /><span className="hidden sm:inline">Tests</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setGodTool("security")} title="Auditoría de seguridad: claves expuestas y código peligroso" aria-label="Seguridad"><ShieldAlert className="size-4 text-red-500" /><span className="hidden sm:inline">Seguridad</span></Button>}
          {isOwner && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setStripeOpen(true)} title="Pagos con Stripe: cobra de verdad en tu web" aria-label="Pagos con Stripe"><CreditCard className="size-4 text-[#635BFF]" /><span className="hidden sm:inline">Pagos Stripe</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setEdgeOpen(true)} title="Depof Cloudflare y Redis: caché, sesiones, almacenamiento, CDN, protección, DNS y distribución" aria-label="Depof Cloudflare y Redis"><CloudflareIcon className="h-4 w-8" /><span className="hidden sm:inline">Depof Cloudflare y Redis</span></Button>}
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setCompileOpen(true)} title="Revisar y compilar el código"><PackageCheck className="size-4" /><span className="hidden sm:inline">Compilación</span></Button>
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => { setProInitialTool("memoria"); setProOpen(true); }} title="Memoria inteligente: lo que este espacio recuerda" aria-label="Memoria inteligente"><Brain className="size-4 text-primary" /><span className="hidden sm:inline">Memoria</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => { setProInitialTool("rendimiento"); setProOpen(true); }} title="Panel de rendimiento: velocidad y problemas de carga de tus páginas" aria-label="Rendimiento"><Gauge className="size-4 text-primary" /><span className="hidden sm:inline">Rendimiento</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setModelsOpen(true)} title="Depof models: todos los modelos sin API key con chatdepofAi" aria-label="Depof models"><Cpu className="size-4 text-primary animate-[spin_8s_linear_infinite]" /><span className="hidden sm:inline">Depof models</span></Button>}
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => { setProInitialTool(undefined); setProOpen(true); }} title="Herramientas Pro: Marketplace, multiventana, tareas, diagramas y más" aria-label="Herramientas Pro"><LayoutGrid className="size-4 text-primary" /><span className="hidden sm:inline">Pro</span></Button>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setTerminalOpen(true)} title="Terminal de comandos bash con node y npm" aria-label="Terminal"><SquareTerminal className="size-4" /><span className="hidden sm:inline">Terminal</span></Button>
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setApiTesterOpen(true)} title="Probador de API: envía HTTP y mira la respuesta" aria-label="Probador de API"><Send className="size-4" /><span className="hidden sm:inline">Probar API</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setTrainOpen(true)} title="Entrenar modelo de texto propio" aria-label="Entrenar modelo"><BrainCircuit className="size-4" /><span className="hidden sm:inline">Entrenar modelo</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setTinyfishOpen({})} title="TinyFish: agente que prueba tus webs" aria-label="TinyFish"><TinyFishIcon className="size-4" /><span className="hidden sm:inline">TinyFish</span></Button>}
          {canEdit && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setBrowserOpen(true)} title="Browser: Chromium para navegar" aria-label="Browser"><Chromium className="size-4 text-sky-500" /><span className="hidden sm:inline">Browser</span></Button>}
          {canEdit && !myPerms.block_ai && <Button variant={agentOpen ? "secondary" : "outline"} size="sm" className="shrink-0" onClick={() => setAgentOpen((open) => !open)}>Agente</Button>}
          {canEdit && !myPerms.block_ai && <Button variant={resumerEnabled ? "secondary" : "outline"} size="sm" className="shrink-0" onClick={() => setResumerConfirm(true)} aria-pressed={resumerEnabled} title="Activar o desactivar Depof Resumer"><BookOpen className="size-4" /><span className="hidden sm:inline">{resumerEnabled ? "Agente resumido activado" : "Activar Agente resumido"}</span></Button>}
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setChangesOpen(true)} title="Ver y revisar cambios"><GitPullRequest /><span>Cambios</span></Button>
          {canEdit && stagedOperations.length > 0 && <Button size="sm" title="Publicar cambios" className="shrink-0" onClick={() => void publishChanges()}><CloudUpload /><span>{`Publish Changes (${stagedOperations.length})`}</span></Button>}
          <Button variant={showPreview || mobilePreview ? "secondary" : "outline"} size="sm" className="shrink-0 gap-2" onClick={() => { const next = !(showPreview || mobilePreview); setShowPreview(next); setMobilePreview(next); }} title="Activar o desactivar la vista previa" aria-label="Activar o desactivar la vista previa"><Eye /><span>Vista previa</span></Button>
          <Button size="icon" className="shrink-0" onClick={() => setFull(true)} title="Vista previa completa" aria-label="Vista previa completa"><Maximize /></Button>
          <Button asChild variant="outline" size="sm" className="shrink-0" title="Abre la web guardada como página real, sin iframe"><a href={`/space/${id}?vista=real`} target="_blank" rel="noopener"><Globe className="size-4" /><span className="hidden sm:inline">Vista real</span></a></Button>
        </div>
      </header>
      <ChristmasGarland className="depof-garland--slim shrink-0" />
      <Dialog open={versionOpen} onOpenChange={setVersionOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Versión de la web</DialogTitle>
            <DialogDescription>Identificador de la versión actual de este espacio.</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border bg-muted/40 p-5 text-center">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Versión actual</p>
            <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-primary">{Number(space.web_version ?? 1).toFixed(2)}</p>
          </div>
          <p className="text-sm text-muted-foreground">Este número se actualiza cuando se agregan, modifican o eliminan archivos de la web.</p>
        </DialogContent>
      </Dialog>
      {storageFullOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/95 p-6 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="storage-full-title">
          <div className="w-full max-w-md space-y-4 text-center">
            <TriangleAlert className="mx-auto size-14 text-destructive" />
            <h2 id="storage-full-title" className="text-2xl font-bold">Uy, el espacio se llenó</h2>
            <p className="text-muted-foreground">Limpia los archivos o no podrás añadir código a tus archivos.</p>
            <div className="space-y-1">
              <div className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-destructive" style={{ width: `${usedPercent}%` }} /></div>
              <p className="text-xs tabular-nums text-muted-foreground">{formatFileSize(usedBytes)} usados de {formatFileSize(storageLimitBytes)} · quedan {formatFileSize(remainingBytes)}</p>
              <p className="text-xs text-muted-foreground">Los 70 GB extra se comparten entre todos los espacios de esta cuenta; los 5 GB base de cada espacio se mantienen.</p>
            </div>
            <Button className="w-full" onClick={() => { setStorageFullOpen(false); setStorageFullDismissed(true); }}><Trash2 />{canEdit ? "Limpiar archivos" : "Entendido"}</Button>
          </div>
        </div>
      )}
      {urlImportNotice && urlImportNotice.warnings.length > 0 && (
        <div className="flex shrink-0 items-start gap-2 border-b border-orange-500/40 bg-orange-500/10 px-3 py-2 text-xs" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-orange-500" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Algunos archivos importados de {(() => { try { return new URL(urlImportNotice.url).hostname; } catch { return urlImportNotice.url; } })()} no se pueden ejecutar en la vista previa. Revísalos para no dejar la web malograda si los necesita sí o sí:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">{urlImportNotice.warnings.map((warning) => <li key={warning} className="break-words">{warning}</li>)}</ul>
          </div>
          <button className="shrink-0 text-muted-foreground hover:text-foreground" onClick={() => saveUrlImportNotice(null)} aria-label="Cerrar aviso"><X className="size-4" /></button>
        </div>
      )}
      {importUrlOpen && canEdit && <ImportUrlDialog spaceId={id} userName={name} files={files} fitsInStorage={fitsInStorage} onClose={() => setImportUrlOpen(false)} onImported={async (result) => {
        saveUrlImportNotice(result.warnings.length ? { url: result.url, warnings: result.warnings } : null);
        void logActivity(id, name, "envió una importación por URL a revisión", result.path, result.url);
        setChangesRefresh((value) => value + 1);
        setChangesOpen(true);
      }} />}
      {offline && (
        <div className="flex shrink-0 items-center gap-2 border-b border-orange-500/40 bg-orange-500/10 px-3 py-1 text-xs" role="status">
          <WifiOff className="size-4 text-orange-500" />
          <span>Sin conexión: ves la copia guardada en este dispositivo. Lo que guardes se subirá al volver internet{pendingOffline ? ` (${pendingOffline} pendiente${pendingOffline === 1 ? "" : "s"})` : ""}.</span>
        </div>
      )}
      {designOpen && canEdit && name && (
        <Suspense fallback={<div className="fixed inset-0 z-[70] grid place-items-center bg-zinc-950 text-zinc-200"><span className="flex items-center gap-2"><Loader2 className="size-5 animate-spin" />Abriendo Depof Design…</span></div>}>
          <DepofDesign spaceId={id} userName={name} files={files} fitsInStorage={fitsInStorage} onStageChanges={stageSpaceOperations} onClose={() => setDesignOpen(false)} onSaved={async (path) => {
            await load();
            const saved = (await supabase.from("files").select("id").eq("space_id", id).eq("path", path).maybeSingle()).data;
            if (saved) setCurrentId(saved.id);
          }} />
        </Suspense>
      )}
      {modelsOpen && canEdit && <DepofModelsDialog spaceId={id} userName={name ?? ""} canEdit={canEdit} onClose={() => setModelsOpen(false)} />}
      {proOpen && <ProToolsDialog {...(proInitialTool !== undefined ? { initialTool: proInitialTool } : {})} onClose={() => setProOpen(false)} ctx={{
        spaceId: id, spaceName: space.name, ownerName: space.owner_name, userName: name, canEdit, isOwner, domain: space.domain,
        files: liveFiles, members, offline, pendingOffline, reload: load,
        openInspector: () => setInspectorOpen(true),
        saveOfflineCopy: async () => { await saveSnapshot(id, { space, files, members }); },
        stageChanges: stageSpaceOperations,
        branchName: activeBranch?.name ?? null,
        previewAt: buildPreviewAt,
        livePeers: live.peers,
        liveConnected: live.connected,
      }} />}
      {dbOpen && <DatabaseDialog spaceId={id} canEdit={canEdit} userName={name} isOwner={isOwner} onClose={() => setDbOpen(false)} fitsInStorage={fitsInStorage} onChanged={refreshDbBytes} />}
      {mysqlOpen && <DatabaseDialog engine="mysql" spaceId={id} canEdit={canEdit} userName={name} isOwner={isOwner} onClose={() => setMysqlOpen(false)} fitsInStorage={fitsInStorage} onChanged={refreshDbBytes} />}
      {secretsOpen && isOwner && <SecretsDialog spaceId={id} owner={name} onClose={() => setSecretsOpen(false)} onSaved={() => setSecretSaved(true)} />}
      <Dialog open={proxyDialogOpen} onOpenChange={setProxyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Proxys guardados</DialogTitle>
            <DialogDescription>Elige qué API Key quieres revocar. Las demás seguirán funcionando.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60dvh] space-y-2 overflow-y-auto">
            {loadingProxyKeys ? <p className="py-4 text-center text-sm text-muted-foreground">Consultando las API Keys guardadas…</p>
              : proxyLoadError ? <p className="py-4 text-center text-sm text-destructive">{proxyLoadError}</p>
              : proxyKeys.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">No hay proxys guardados en este espacio tuyo.</p>
              : proxyKeys.map((keyName) => (
                <div key={keyName} className="flex items-center justify-between gap-3 rounded-md border p-3">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-sm font-medium">{keyName}</p>
                    <p className="text-xs text-muted-foreground">ID: <span className="font-mono">{getProxyDisplayId(id, keyName)}</span></p>
                  </div>
                  <Button size="sm" variant="destructive" disabled={revokingProxyKey !== null} onClick={async () => {
                    if (!window.confirm(`¿Revocar solo ${keyName}? Los demás proxys no se modificarán.`)) return;
                    setRevokingProxyKey(keyName);
                    try {
                      const { data: sessionData } = await authClient.auth.getSession(); const accessToken = sessionData.session?.access_token; if (!accessToken) throw new Error("Inicia sesión para revocar API Keys."); const result = await revokeOneProxy({ data: { spaceId: id, owner: name ?? "", keyName, accessToken } });
                      if (result.error) { alert(result.error); return; }
                      setProxyKeys((current) => current.filter((item) => item !== keyName));
                      alert(result.deleted > 0 ? `Proxy ${keyName} revocado.` : `No se encontró la clave ${keyName}.`);
                    } catch { alert(`No se pudo revocar ${keyName}.`); }
                    finally { setRevokingProxyKey(null); }
                  }}>{revokingProxyKey === keyName ? "Revocando…" : "REVOCAR"}</Button>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!imagePreviewFile} onOpenChange={(open) => { if (!open) setImagePreviewFile(null); }}>
        <DialogContent className="flex h-[90dvh] w-[min(96vw,1200px)] max-w-none flex-col gap-3 overflow-hidden p-4 sm:rounded-xl">
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle className="truncate">Vista previa de imagen</DialogTitle>
            <DialogDescription className="truncate">{imagePreviewFile ? displayName(imagePreviewFile) : ""}</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-md bg-muted/40 p-2">
            {imagePreviewFile && getImagePreviewSource(imagePreviewFile) ? (
              <img src={getImagePreviewSource(imagePreviewFile)} alt={displayName(imagePreviewFile)} className="block max-h-full max-w-full object-contain" />
            ) : (
              <p className="text-sm text-muted-foreground">Añade un código de imagen.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Historial de versiones</DialogTitle>
            <DialogDescription className="break-all">{current ? displayName(current) : ""}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {historyVersions.map((version, index) => (
              <div key={version.id} className="rounded-md border p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    Versión {historyVersions.length - index} · {new Date(version.created_at).toLocaleString("es-PE")}
                  </span>
                  {canEdit && <Button size="sm" variant="outline" onClick={() => void restoreVersion(version)}><RotateCcw className="size-4" />Restaurar</Button>}
                </div>
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 text-xs">{version.content}</pre>
              </div>
            ))}
            {historyVersions.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay versiones guardadas de este archivo. Cada vez que un cambio se aprueba en «Cambios», la versión anterior se guarda aquí (hasta 50).</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <SpaceChangesDialog open={changesOpen} onClose={() => setChangesOpen(false)} spaceId={id} userName={name} isOwner={isOwner} canApprove={isOwner || me?.status === "approved"} refreshKey={changesRefresh} onChanged={() => void load()} onApproved={(title) => { if (isOwner) showTopNotice(`Recientemente se autorizó el cambio: ${title}`, true); }} isPrivate={!!space.is_private} />
      <Dialog open={resumerConfirm} onOpenChange={setResumerConfirm}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{resumerEnabled ? "Desactivar Agente resumido" : "Activar Agente resumido"}</DialogTitle><DialogDescription>{resumerEnabled ? "Depof Resumer dejará de mostrarse en la vista previa y las publicaciones compatibles." : "Depof Resumer podrá analizar el código de esta web y responder preguntas. Usará la conexión Gemini configurada en los secretos de Supabase."}</DialogDescription></DialogHeader>
          {resumerEnabled ? (
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setResumerConfirm(false)}>Cancelar</Button><Button variant="destructive" onClick={() => void saveResumerEnabled("scheduled")}>Desactivar</Button></div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => void saveResumerEnabled("code")}>Poner en el código</Button>
              <Button onClick={() => void saveResumerEnabled("scheduled")}>Poner programado</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <DepofAiPanel spaceId={id} spaceName={space.name} files={liveFiles} activeFilePath={current?.path ?? ""} open={agentOpen} onClose={() => setAgentOpen(false)} onApplyChanges={applyAiChanges} onRequestPublish={(domain) => { setAiPublishDomain(domain); setPublishOpen(true); }} />
      <IdeCompilationDialog open={compileOpen} files={liveFiles} onClose={() => setCompileOpen(false)} />
      {isOwner && <StripeDialog open={stripeOpen} onClose={() => setStripeOpen(false)} spaceId={id} owner={name ?? ""} domain={space.domain} />}
      {canEdit && <DepofEdgeDialog open={edgeOpen} onClose={() => { setEdgeOpen(false); void load(); }} spaceId={id} userName={name ?? ""} canEdit={canEdit} domain={space.domain} />}
      <DepofInspectorDialog open={inspectorOpen} files={liveFiles} spaceId={id} onClose={() => setInspectorOpen(false)} />
      {passwordOpen && isOwner && <SitePasswordDialog spaceId={id} domain={space.domain} onClose={() => setPasswordOpen(false)} onChanged={setPasswordOn} />}
      {apiTesterOpen && canEdit && <ApiTesterDialog domain={space.domain} onClose={() => setApiTesterOpen(false)} />}
      {trainOpen && canEdit && <TrainModelDialog spaceId={id} userName={name} files={files} fitsInStorage={fitsInStorage} onStageChanges={stageSpaceOperations} onSaved={load} onClose={() => setTrainOpen(false)} />}
      {tinyfishOpen && <TinyFishDialog spaceId={id} {...(tinyfishOpen.message !== undefined ? { initialMessage: tinyfishOpen.message } : {})} onClose={() => setTinyfishOpen(null)} />}
      {browserOpen && <BrowserDialog spaceId={id} onClose={() => setBrowserOpen(false)} onAutomate={(url) => setTinyfishOpen({ message: `Prueba ${url}` })} />}
      {terminalOpen && <TerminalDialog spaceId={id} spaceName={space.name} userName={name} canEdit={canEdit} onClose={() => setTerminalOpen(false)} onFilesChanged={() => void load()} />}
      {canPublish && space && <PublishBrowserDialog open={publishBrowserOpen} spaceId={id} spaceName={space.name} userName={name ?? ""} onClose={() => setPublishBrowserOpen(false)} onOpenBrowser={(d) => { setPublishBrowserOpen(false); setDepofBrowserOpen(d); }} />}
      {depofBrowserOpen !== false && <DepofBrowser initialDomain={depofBrowserOpen || undefined} onClose={() => setDepofBrowserOpen(false)} />}
      {seoOpen && canEdit && <SeoDialog spaceId={id} userName={name} panelsEnabled={panelCompatibility} onClose={() => setSeoOpen(false)} />}
      {indexOpen && canEdit && <IndexDialog spaceId={id} userName={name} onClose={() => setIndexOpen(false)} />}
      {watermarkOpen && <WatermarkDialog spaceId={id} userName={name} ownerName={space.owner_name} canEdit={canEdit} wm={wm} onSaved={setWm} onClose={() => setWatermarkOpen(false)} />}
      {appOpen && canEdit && <AppInstallDialog spaceName={space.name} domain={space.domain} logoUrl={space.logo_url ?? null} onPublish={() => { setAppOpen(false); setPublishOpen(true); }} onClose={() => setAppOpen(false)} />}
      {publishOpen && <PublishDialog spaceId={id} currentDomain={space?.domain ?? ""} {...(aiPublishDomain !== null ? { initialDomain: aiPublishDomain } : {})} autoPublish={aiPublishDomain !== null} canRestore={canEdit} storageLeftBytes={Math.max(0, storageLimitBytes - usedBytes)} onRestored={() => void load()} onStageChanges={stageSpaceOperations} onGithubPages={() => { setPublishOpen(false); setGithubPagesOpen(true); }} onCustomDomain={() => { setPublishOpen(false); setCustomDomainOpen(true); }} onPublished={(d) => setSpace((x) => (x ? { ...x, domain: d } : x))} onClose={() => { setPublishOpen(false); setAiPublishDomain(null); }} />}
      {godTool === "github-import" && canEdit && <ImportGithubDialog onClose={() => setGodTool(null)} onImport={importGithubFiles} />}
      {godTool === "github" && <ExportGithubDialog spaceId={id} userName={name ?? ""} canCompile={canPublish} spaceName={space.name} files={files} onClose={() => setGodTool(null)} />}
      {godTool === "tests" && canEdit && <TestsDialog spaceId={id} files={files} onClose={() => setGodTool(null)} />}
      {godTool === "security" && canEdit && <SecurityAuditDialog files={files} onClose={() => setGodTool(null)} />}
      {godTool === "images" && canEdit && <ImageOptimizerDialog spaceId={id} files={files} onStageChanges={stageSpaceOperations} onClose={() => setGodTool(null)} onDone={() => void load()} />}
      {godTool === "theme" && canEdit && <ThemeDialog spaceId={id} files={files} onStageChanges={stageSpaceOperations} onClose={() => setGodTool(null)} onDone={() => void load()} />}
      {godTool === "i18n" && canEdit && <I18nDialog spaceId={id} files={files} onStageChanges={stageSpaceOperations} onClose={() => setGodTool(null)} onDone={() => void load()} />}
      {godTool === "a11y" && canEdit && <ToggleRuntimeDialog onStageChanges={stageSpaceOperations} title="Accesibilidad" icon={<Accessibility className="size-5 text-blue-500" />} path={A11Y_PATH} build={a11yRuntime} spaceId={id} files={files} onClose={() => setGodTool(null)} onDone={() => void load()}
        description={<>Añade un botón ♿ a tu web para que cada visitante pueda agrandar el texto, subir el contraste, resaltar enlaces, quitar animaciones, separar letras, usar cursor grande y <b>escuchar la página en voz alta</b>. Se recuerda en su navegador.</>} />}
      {godTool === "search" && canEdit && <ToggleRuntimeDialog onStageChanges={stageSpaceOperations} title="Buscador" icon={<TextSearch className="size-5 text-violet-500" />} path={SEARCH_PATH} build={() => searchRuntime(buildSearchIndex(files))} spaceId={id} files={files} onClose={() => setGodTool(null)} onDone={() => void load()} refreshLabel="Actualizar índice"
        description={<>Búsqueda instantánea en <b>todas las páginas</b> de tu web: botón 🔍 o <kbd>Ctrl</kbd>+<kbd>K</kbd>, resultados por sección y salto directo al lugar. Funciona sin APIs. Cuando cambies textos, toca <b>Actualizar índice</b>.</>}
        extra={<p className="text-xs text-muted-foreground">Índice actual: {buildSearchIndex(files).length} secciones en {files.filter((f) => !f.is_folder && /\.html?$/i.test(f.path) && !f.path.startsWith(".depof")).length} páginas.</p>} />}
      {publishGithubOpen && <PublishGithubDialog spaceId={id} spaceName={space.name} userName={name} onClose={() => setPublishGithubOpen(false)} />}
      {githubPagesOpen && <GithubPagesDialog spaceId={id} spaceName={space.name} userName={name} onClose={() => setGithubPagesOpen(false)} />}
      {customDomainOpen && <CustomDomainDialog spaceId={id} spaceName={space.name} userName={name} onClose={() => setCustomDomainOpen(false)} />}
      {publishNetlifyOpen && <PublishNetlifyDialog spaceId={id} spaceName={space.name} userName={name} onClose={() => setPublishNetlifyOpen(false)} />}
      <Dialog open={!!infoFile} onOpenChange={(open) => { if (!open) setInfoFile(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Información {infoFile?.is_folder ? "de la carpeta" : "del archivo"}</DialogTitle>
            <DialogDescription className="break-all">{infoFile ? displayName(infoFile) : ""}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Tipo</span>
              <span>{infoFile?.is_folder ? "Carpeta" : "Archivo"}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Fecha de modificación</span>
              <span className="text-right">{infoDate ? new Date(infoDate).toLocaleString("es-PE") : "No disponible"}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Tamaño{infoFile?.is_folder ? " total" : ""}</span>
              <span>{formatFileSize(infoSize)}</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {isOwner && pending.map((m) => (
        <div key={m.id} className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-accent px-3 py-1 text-sm text-accent-foreground">
          <span className="flex items-center gap-1"><AiAvatar name={m.user_name} size={16} /><b>{m.user_name}</b> quiere entrar a tu espacio. ¿Quieres autorizar a {m.user_name}?</span>
          <Button size="sm" onClick={() => decide(m, true)}>Autorizar</Button>
          <Button variant="outline" size="sm" onClick={() => decide(m, false)}>Rechazar</Button>
        </div>
      ))}
      {!canEdit && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-muted px-3 py-1 text-sm">
          {me ? <span>Tu solicitud está esperando que {space.owner_name} te autorice.</span>
            : <><span>Estás viendo este espacio. Para editar, pide unirte.</span>
              <Button size="sm" onClick={join}>Unir</Button></>}
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside className="flex w-36 min-h-0 shrink-0 flex-col border-r bg-sidebar sm:w-44 lg:w-60">
          <div className="shrink-0 px-1 pt-2 sm:px-2">
            <div className="flex h-9 w-full items-center gap-2 rounded-md border bg-background px-2 text-muted-foreground focus-within:ring-1 focus-within:ring-ring">
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <input type="search" value={fileSearch} onChange={(event) => setFileSearch(event.target.value)} placeholder="Buscar archivos y carpetas" aria-label="Buscar archivos y carpetas" className="min-w-0 w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground" />
              {canEdit && (
                <button type="button" onClick={organizeFiles} title="Organizar todos los archivos" aria-label="Organizar archivos" className="flex shrink-0 items-center gap-1 rounded px-1 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted">
                  <ArrowDownAZ className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {!filesOrganized && <span>Organizar</span>}
                </button>
              )}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-1 font-mono text-sm sm:p-2">
            {!fileSearch.trim() && currentFolderPath && (
              <div className="mb-2 flex justify-end border-b pb-2">
                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => { const parent = currentFolderPath.includes("/") ? currentFolderPath.slice(0, currentFolderPath.lastIndexOf("/")) : ""; setCurrentFolderPath(parent); setCurrentId(null); }} title="Salir de la carpeta" aria-label="Salir de la carpeta"><X className="size-4" /></Button>
              </div>
            )}
            {filesToDisplay.map((f) => {
              const label = displayName(f);
              const locked = !space.is_private && isPrivatePath(privateItems, f.path);
              const canTouch = canEdit && (!locked || isOwner);
              return (
                <div key={f.id} onContextMenu={(event) => event.preventDefault()} className={`group flex items-center rounded px-2 py-1 ${f.id === currentId ? "bg-sidebar-accent" : "hover:bg-sidebar-accent"}`}>
                  <Button variant="ghost" className="h-7 min-w-0 flex-1 justify-start overflow-hidden px-0 font-mono" title={locked ? `${f.path} (privado)` : f.path} onClick={() => {
                    if (locked && !isOwner) { showTopNotice(`🔒 ${f.is_folder ? "Esta carpeta" : "Este archivo"} es privado. Solo ${space.owner_name} puede abrirlo.`); return; }
                    if (f.is_folder) { setCurrentFolderPath(f.path); setCurrentId(null); }
                    else setCurrentId(f.id);
                  }}><span className="truncate"><span className="relative inline-block">{f.is_folder ? <FolderClosed className="inline size-4 fill-sky-400/80 align-[-3px] text-sky-500" aria-hidden="true" /> : <FileCode2 className="inline size-4 align-[-3px] text-muted-foreground" aria-hidden="true" />}{locked && <span className="absolute left-1/2 top-[55%] grid size-[11px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-background/90 shadow-sm ring-1 ring-border" aria-label="Privado"><Lock className="size-[7px] text-foreground" strokeWidth={3} /></span>}</span> {label}</span></Button>
                  {isImagePreviewFile(f) && !(locked && !isOwner) && <Button variant="ghost" size="icon" onClick={() => setImagePreviewFile(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Vista previa de ${label}`} aria-label={`Vista previa de ${label}`}><Eye className="size-3" /></Button>}
                  {isOwner && !space.is_private && <Button variant="ghost" size="icon" disabled={privacyBusy === f.path} onClick={() => void togglePrivate(f)} className={`h-7 w-6 shrink-0 ${privateItems.some((p) => p.path === f.path) ? "text-foreground" : "text-muted-foreground"}`} title={privateItems.some((p) => p.path === f.path) ? `Quitar privado a ${label}` : `Hacer privado ${label}`} aria-label={privateItems.some((p) => p.path === f.path) ? `Quitar privado a ${label}` : `Hacer privado ${label}`} aria-pressed={privateItems.some((p) => p.path === f.path)}><Lock className="size-3" /></Button>}
                  {canTouch && <Button variant="ghost" size="icon" onClick={() => rename(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Renombrar ${label}`} aria-label={`Renombrar ${label}`}><Pencil className="size-3" /></Button>}
                  {canTouch && !f.is_folder && <Button variant="ghost" size="icon" onClick={() => void duplicateFile(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Duplicar ${label}`} aria-label={`Duplicar ${label}`}><Copy className="size-3" /></Button>}
                  {canTouch && <Button variant="ghost" size="icon" onClick={() => del(f)} className="h-7 w-6 shrink-0 text-muted-foreground" title={`Borrar ${f.path}`} aria-label={`Borrar ${f.path}`}><Trash2 className="size-3" /></Button>}
                </div>
              );
            })}
            {filesToDisplay.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">{fileSearch.trim() ? "No se encontraron coincidencias." : "Esta carpeta está vacía."}</p>}
          </div>
          <div className="shrink-0 border-t px-2 py-1.5 text-xs sm:hidden">
            <div className="flex items-center gap-1 tabular-nums"><HardDrive className="size-3" />{formatFileSize(usedBytes)} / {formatFileSize(storageLimitBytes)}</div>
          </div>
          {canEdit && storageFull && <p className="shrink-0 border-t bg-destructive/10 px-2 py-1.5 text-xs text-destructive">Espacio lleno: borra archivos para seguir añadiendo código.</p>}
          {canEdit && (
            <div className="grid shrink-0 gap-1 border-t p-1.5">
              <Button size="sm" className="group justify-start px-2" onClick={() => add(false)}><FilePlus className="depof-create-file-icon" />Nuevo archivo</Button>
              <Button variant="outline" size="sm" className="group justify-start px-2" onClick={() => add(true)}><FolderPlus className="depof-create-folder-icon" />Nueva carpeta</Button>
            </div>
          )}
          <Button variant="ghost" onClick={() => setDbOpen(true)} className="group h-auto shrink-0 flex-col items-start gap-0.5 whitespace-normal rounded-none border-t px-2 py-2 text-left text-xs transition-colors duration-300 hover:bg-primary/5 hover:text-primary" title={backendHost ?? DEPOF_DB_HOST}><span className="flex items-center gap-2"><Database className="size-4 shrink-0 text-primary animate-[bounce_2.4s_ease-in-out_infinite] transition-transform duration-300 ease-out group-hover:scale-110" />Base de datos</span><span className="w-full truncate font-mono text-[10px] text-muted-foreground">{backendHost ?? DEPOF_DB_HOST}</span></Button>
          <Button variant="ghost" onClick={() => setMysqlOpen(true)} className="group h-auto shrink-0 flex-col items-start gap-0.5 whitespace-normal rounded-none border-t px-2 py-2 text-left text-xs transition-colors duration-300 hover:bg-primary/5 hover:text-primary" title={mysqlHostName}><span className="flex items-center gap-2"><Database className="size-4 shrink-0 text-primary animate-[bounce_2.4s_ease-in-out_infinite] transition-transform duration-300 ease-out group-hover:scale-110" />Base de datos con MySQL</span><span className="w-full truncate font-mono text-[10px] text-muted-foreground">{mysqlHostName}</span></Button>
        </aside>

        <section className={`${mobilePreview ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-1 flex-col`}>
          {current ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b px-2 py-1 font-mono text-sm">
                <span className="min-w-0 truncate" title={current.path}>{displayName(current)}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <TestRunnerButton onClick={() => setTestsOpen(true)} />
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" onClick={() => setCurrentId(null)} title="Salir del archivo" aria-label="Salir del archivo"><X className="size-5" /></Button>
                  <Button variant="outline" size="icon" className="relative h-8 w-8" onClick={() => setHistoryOpen(true)} title="Historial de versiones" aria-label="Historial de versiones"><History />{historyVersions.length > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-[10px] leading-4 text-primary-foreground">{historyVersions.length}</span>}</Button>
                  {canEdit && <Button size="icon" className="h-8 w-8 shrink-0" onClick={() => void saveFile()} title="Guardar" aria-label="Guardar"><Save /></Button>}
                </div>
              </div>
              <LiveFileBanner samePath={live.samePath} remote={live.remote} currentDraft={draft} canEdit={canEdit} onApply={(content) => { live.markApplied(content); setDraft(content); }} onDismiss={live.clearRemote} />
              {current.path.toLowerCase().endsWith(".depof") && <DepofPackBar path={current.path} value={draft} readOnly={!canEdit} author={name ?? undefined} spaceFiles={files.filter((file) => !file.is_folder && !isMetaPath(file.path) && file.id !== current.id).map((file) => ({ path: file.path, content: file.content ?? "" }))} onChange={setDraft} onExtract={(inner) => stageImportedFiles(inner, "sacó archivos de un .depof", current.path, "Este .depof no guarda archivos.")} />}
              {/\.(xlsx|xls)$/i.test(current.path) ? <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"><span className="font-semibold text-foreground">Archivo de Excel</span><span>El contenido se muestra en la vista previa de la derecha. Importa el archivo Excel para conservar sus datos.</span></div> : current.path.toLowerCase().endsWith(".def") ? <DefFormatEditor value={draft} readOnly={!canEdit} onChange={setDraft} /> : <SmartCodeEditor value={draft} readOnly={!canEdit} path={current.path} files={files.map((file) => file.path)} onChange={setDraft} remoteCursors={live.cursorsHere} onCursor={live.sendCursor} />}
              {canEdit && <>
                <input
                  ref={assetInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
                  className="hidden"
                  onChange={(event) => void attachImage(event.target.files?.[0])}
                />
                <input
                  ref={audioInputRef}
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
                  className="hidden"
                  onChange={(event) => void attachAudio(event.target.files?.[0])}
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept=".mp4,.webm,.ogv,.mov,video/mp4,video/webm,video/ogg,video/quicktime"
                  className="hidden"
                  onChange={(event) => void attachVideo(event.target.files?.[0])}
                />
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-background px-3 py-2">
                  <Button type="button" variant="outline" size="sm" disabled={uploadingAsset} onClick={() => assetInputRef.current?.click()}>
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="3" />
                      <circle cx="10" cy="9" r="2.3" />
                      <path d="M5.5 18c.4-2.4 2.1-3.8 4.5-3.8s4.1 1.4 4.5 3.8" />
                    </svg>
                    {uploadingAsset ? "Guardando imagen…" : "Adjuntar imagen"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={uploadingAudio} onClick={() => audioInputRef.current?.click()}>
                    <Music className="size-4" />
                    {uploadingAudio ? "Guardando audio…" : "Adjuntar audio"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={!draft || !canEdit} onClick={() => void clearFile()} title="Limpiar todo el código de este archivo">
                    <Eraser className="size-4" />
                    Limpiar
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={uploadingVideo} onClick={() => videoInputRef.current?.click()}>
                    <Video className="size-4" />
                    {uploadingVideo ? "Guardando vídeo…" : "Adjuntar vídeo"}
                  </Button>
                  <span className="min-w-0 truncate text-xs text-muted-foreground">Se guardará en public/assets/ y podrás insertarlo en tu web con la etiqueta de vídeo.</span>
                </div>
              </>}
            </>
          ) : <SpaceRepoHome
            spaceName={space.name}
            ownerName={space.owner_name}
            isPrivate={!!space.is_private}
            folder={fileSearch.trim() ? "" : currentFolderPath}
            totalFiles={files.filter((f) => !f.is_folder && !f.path.startsWith(".depof/")).length}
            lastChange={files.reduce<string | null>((max, f) => { const d = f.updated_at ?? f.created_at ?? null; return d && (!max || d > max) ? d : max; }, null)}
            entries={filesToDisplay.map((f) => ({ id: f.id, name: displayName(f), path: f.path, is_folder: f.is_folder, date: f.updated_at ?? f.created_at ?? null, locked: !space.is_private && isPrivatePath(privateItems, f.path) }))}
            branchSlot={<BranchSelector spaceId={id} userName={name ?? ""} ownerName={space.owner_name} isOwner={isOwner} canEdit={canEdit} branches={branches} activeId={activeBranch?.id ?? null} pendingChanges={stagedOperations.length} onSwitch={switchBranch} onBringToMain={bringBranchToMain} />}
            branchCount={branches.length}
            branchName={activeBranch?.name ?? null}
            collaborators={collaborators.length}
            lastActivity={(() => { try { const a = JSON.parse(mainFiles.find((f) => f.path === metaPath("actividad"))?.content ?? "[]") as ActivityEntry[]; const l = Array.isArray(a) ? [...a].reverse().find((x) => !x.private) : null; return l ? { user: l.user, text: l.customTitle ?? `${l.action}${l.path ? ` · ${l.path}` : ""}`, at: l.at } : null; } catch { return null; } })()}
            about={(() => { const r = files.find((f) => !f.is_folder && /^readme\.md$/i.test(f.path)); return r?.content?.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("#") && !l.startsWith("```")) ?? null; })()}
            readme={(() => { const r = files.find((f) => !f.is_folder && /^readme\.md$/i.test(f.path)); return r && !(isPrivatePath(privateItems, r.path) && !isOwner) ? { name: r.path, content: r.content ?? "" } : null; })()}
            onUp={() => { const parent = currentFolderPath.includes("/") ? currentFolderPath.slice(0, currentFolderPath.lastIndexOf("/")) : ""; setCurrentFolderPath(parent); setCurrentId(null); }}
            onOpen={(entry) => {
              const f = files.find((x) => x.id === entry.id);
              if (!f) return;
              if (entry.locked && !isOwner) { showTopNotice(`🔒 ${f.is_folder ? "Esta carpeta" : "Este archivo"} es privado. Solo ${space.owner_name} puede abrirlo.`); return; }
              if (f.is_folder) { setCurrentFolderPath(f.path); setCurrentId(null); } else setCurrentId(f.id);
            }}
          />}
        </section>

        {(showPreview || mobilePreview) && (
          <section className={`${mobilePreview ? "block" : "hidden"} ${showPreview ? "md:block" : "md:hidden"} relative min-h-0 min-w-0 flex-1 border-l bg-preview md:w-[40%] md:flex-none`}>
            {current && isSpreadsheetFile(current.path) ? <SpreadsheetPreview path={current.path} content={current.content ?? ""} /> : current && isPdfFile(current.path) ? <PdfPreview path={current.path} content={current.content ?? ""} /> : <NextPreview files={previewFiles} fallback={preview} nodeUrl={`/node/${id}`} previewBase={previewBase} pagePath={previewPagePath} buildPage={buildPreviewAt} title="Vista previa" className="min-h-0 w-full flex-1 border-0" hideChrome={shownHidden} />}
            {previewFiles.some((file) => !file.is_folder && /\.vue$/i.test(file.path)) && !full && <VuePreviewSelector spaceId={id} version={vuePreviewVersion} onVersionChange={setVuePreviewVersion} />}
            <DepofResumer spaceId={id} spaceName={space.name} files={previewFiles} enabled={resumerEnabled} />
            {!shownHidden && <WatermarkBadge wm={wm} onOpen={() => setWatermarkOpen(true)} />}
            {ocultaToggle}
          </section>
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 overflow-x-auto border-t bg-sidebar px-2 py-1.5 text-xs sm:px-4" aria-label="Colaboradores">
        <span className="flex shrink-0 items-center gap-1 font-medium text-muted-foreground"><Users className="size-4" />Colaboradores</span>
        <Button size="sm" variant="outline" className="shrink-0" onClick={() => setCollaboratorChatOpen(true)}>Chat colaboradores</Button>
        <span className="flex shrink-0 items-center gap-1 rounded-full border bg-background px-2 py-0.5" title="Propietario del espacio"><AiAvatar name={space.owner_name} size={16} /><b>{space.owner_name}</b><span className="text-muted-foreground">· propietario</span></span>
        {collaborators.map((m) => (
          <span key={m.id} className="flex shrink-0 items-center gap-1 rounded-full border bg-background py-0.5 pl-2 pr-1">
            <AiAvatar name={m.user_name} size={16} />{m.user_name}
            {roleOf(m.user_name)?.role_name && <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary" title="Rol">{roleOf(m.user_name)?.role_name}</span>}
            {isOwner && roleOf(m.user_name)?.status === "pending" && <span className="text-[10px] text-muted-foreground">(pendiente)</span>}
            {isOwner && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs" onClick={() => setRoleFor(m.user_name)} title={`Rol y permisos de ${m.user_name}`} aria-label={`Rol y permisos de ${m.user_name}`}><Tag className="size-3" />Rol</Button>}
            {isOwner && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs text-destructive hover:text-destructive" onClick={() => void removeCollaborator(m)} title={`Quitar a ${m.user_name}`} aria-label={`Quitar a ${m.user_name}`}><UserMinus className="size-3" />Quitar</Button>}
          </span>
        ))}
        {collaborators.length === 0 && <span className="shrink-0 text-muted-foreground">{isOwner ? "Aún no has invitado a nadie." : "Todavía no hay colaboradores."}</span>}
      </footer>

      <RoleNotices spaceId={id} me={name} isOwner={isOwner} roles={roles} onChanged={() => void refreshRoles()} />
      {isOwner && <RolesListDialog open={rolesListOpen} onClose={() => setRolesListOpen(false)} collaborators={collaborators} roleOf={roleOf} onPick={(user) => setRoleFor(user)} />}
      <UploadImageConfirmDialog file={pickedImage} existing={spaceAssets.map((a) => a.path)} onCancel={() => setPickedImage(null)} onConfirm={(file) => void confirmUploadImage(file)} />
      <SpaceAssetsDialog open={assetsOpen} onClose={() => setAssetsOpen(false)} assets={spaceAssets} spaceId={id} canEdit={canEdit} highlight={highlightAsset} onDelete={deleteAsset} onUpload={() => galleryInputRef.current?.click()} />
      {canEdit && <ImportDepofDialog open={importDepofOpen} onClose={() => setImportDepofOpen(false)} onImport={importDepofFile} />}
      <ShareSpaceDialog open={shareOpen} onClose={() => setShareOpen(false)} spaceId={id} spaceName={space.name} isPrivate={!!space.is_private} />
      {isOwner && <GenerateVideoDialog open={videoOpen} onClose={() => setVideoOpen(false)} spaceId={id} spaceName={space.name} files={filesWithStaged} stage={stageSpaceOperations} onSaved={(path) => showTopNotice(`🎬 Vídeo listo en «${path}». Pulsa Publish Changes para guardarlo.`)} />}
      {isOwner && <ManageVideosDialog open={videosOpen} onClose={() => setVideosOpen(false)} files={filesWithStaged} stage={stageSpaceOperations} />}
      <TemplatesDialog open={templatesOpen} onClose={() => setTemplatesOpen(false)} onApply={applyTemplate} canEdit={canEdit} />
      {isOwner && roleFor && <RoleDialog open onClose={() => setRoleFor(null)} spaceId={id} owner={name ?? ""} member={roleFor} role={roleOf(roleFor)} onChanged={() => void refreshRoles()} />}
      <CollaboratorChat spaceId={id} myName={name} ownerName={space.owner_name} spaceName={space.name} members={members} open={collaboratorChatOpen} onOpen={() => setCollaboratorChatOpen(true)} onClose={() => setCollaboratorChatOpen(false)} />
      <ReportUsersDialog spaceId={id} myName={name} ownerName={space.owner_name} members={members} open={reportUsersOpen} onClose={() => setReportUsersOpen(false)} />

      {full && (
        <div className="fixed inset-0 z-50 flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
          {!shownHidden && <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5">
            <span className="min-w-0 truncate font-mono text-sm">{space.name}</span>
            <a href={`${previewBase}${previewPagePath}?guardada=1`} target="_blank" rel="noopener" className="ml-auto hidden min-w-0 max-w-[50%] truncate rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs text-muted-foreground hover:text-foreground sm:block" title="Dirección real de la vista previa (versión guardada)">{`depof.lovable.app${previewBase}${previewPagePath}`}</a>
            <Button variant="outline" size="icon" onClick={() => setFull(false)} title="Cerrar" aria-label="Cerrar"><X /></Button>
          </div>}
          <div className="relative flex min-h-0 flex-1 flex-col">
            {current && isSpreadsheetFile(current.path) ? <SpreadsheetPreview path={current.path} content={current.content ?? ""} /> : current && isPdfFile(current.path) ? <PdfPreview path={current.path} content={current.content ?? ""} /> : <NextPreview files={previewFiles} fallback={preview} nodeUrl={`/node/${id}`} previewBase={previewBase} pagePath={previewPagePath} buildPage={buildPreviewAt} title="Vista previa completa" className="min-h-0 w-full flex-1 border-0 bg-preview" forceFallback={isImagePreviewFile(current)} hideChrome={shownHidden} />}
            {previewFiles.some((file) => !file.is_folder && /\.vue$/i.test(file.path)) && <VuePreviewSelector spaceId={id} version={vuePreviewVersion} onVersionChange={setVuePreviewVersion} />}
            <DepofResumer spaceId={id} spaceName={space.name} files={previewFiles} enabled={resumerEnabled} />
            {!shownHidden && <WatermarkBadge wm={wm} onOpen={() => setWatermarkOpen(true)} />}
            {ocultaToggle}
          </div>
        </div>
      )}
    </div>
  );
}
