// «Duo de corazón»: un colaborador aprobado pide ser Duo del propietario de un espacio.
// Todo se guarda en .depof/duo.json del propio espacio (sin tablas nuevas).

export const DUO_META = "duo";
export const DUO_FILE = ".depof/duo.json";
/** DPS que gana cada integrante cuando un Colaborador Duo edita uno de sus archivos. */
export const DUO_EDIT_DPS = 10;
/** El mismo archivo solo suma DPS una vez por hora, para que no se puedan inflar guardando muchas veces. */
export const EDIT_COOLDOWN_MS = 60 * 60 * 1000;
export const MAX_EDITS = 2000;

export type DuoEdit = { at: string; path: string };
export type DuoRequest = { id: string; from: string; at: string; status: "pending" | "accepted" | "declined"; decidedAt?: string; edits?: DuoEdit[] };
export type DuoData = { requests: DuoRequest[] };

export const normName = (n: string) => n.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function parseDuo(raw: string | null | undefined): DuoData {
  try {
    const v = JSON.parse(raw ?? "") as Partial<DuoData>;
    return { requests: Array.isArray(v?.requests) ? v.requests.filter((r): r is DuoRequest => !!r && typeof r.from === "string" && typeof r.id === "string") : [] };
  } catch { return { requests: [] }; }
}

export const duoOf = (data: DuoData, user: string) => data.requests.find((r) => normName(r.from) === normName(user) && r.status !== "declined");
export const isDuo = (data: DuoData, user: string) => duoOf(data, user)?.status === "accepted";
/** DPS extra que recibe el propietario por las ediciones de todos sus Duos aceptados. */
export const duoBonus = (data: DuoData) => data.requests.filter((r) => r.status === "accepted").reduce((sum, r) => sum + (r.edits?.length ?? 0) * DUO_EDIT_DPS, 0);
/** DPS extra que recibe el colaborador Duo por sus propias ediciones aceptadas. */
export const duoBonusForUser = (data: DuoData, user: string) => data.requests.filter((r) => r.status === "accepted" && normName(r.from) === normName(user)).reduce((sum, r) => sum + (r.edits?.length ?? 0) * DUO_EDIT_DPS, 0);
