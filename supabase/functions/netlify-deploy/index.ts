const corsHeaders = {
  "Access-Control-Allow-Origin": "https://depof.lovable.app",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

type Diagnostic = {
  service: string;
  origin: string;
  action: string;
  stage: string;
  endpoint: string;
  method: string;
  httpStatus: number | null;
  statusText: string | null;
  originalMessage: string;
  responseBody: string | null;
  requestId: string | null;
  timestamp: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

function safeDiagnosticText(value: string) {
  return value
    .replace(/Bearer\s+[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/("(?:access_token|refresh_token|token|password|secret|api_key|apikey)"\s*:\s*")[^"]*"/gi, '$1[REDACTED]"')
    .slice(0, 3000);
}

function makeDiagnostic(input: Partial<Diagnostic> & Pick<Diagnostic, "action" | "stage" | "endpoint" | "method" | "originalMessage">): Diagnostic {
  return {
    service: input.service ?? "Netlify",
    origin: input.origin ?? "Supabase Edge Function: netlify-deploy",
    action: input.action,
    stage: input.stage,
    endpoint: input.endpoint,
    method: input.method,
    httpStatus: input.httpStatus ?? null,
    statusText: input.statusText ?? null,
    originalMessage: safeDiagnosticText(input.originalMessage),
    responseBody: input.responseBody ? safeDiagnosticText(input.responseBody) : null,
    requestId: input.requestId ?? null,
    timestamp: input.timestamp ?? new Date().toISOString(),
  };
}

function diagnosticError(
  message: string,
  status: number,
  diagnostic: Diagnostic,
) {
  console.error("netlify-deploy diagnostic:", JSON.stringify(diagnostic));
  return json({ error: message, diagnostics: diagnostic }, status);
}

class NetlifyApiError extends Error {
  status: number;
  diagnostics: Diagnostic;

  constructor(message: string, status: number, diagnostics: Diagnostic) {
    super(message);
    this.name = "NetlifyApiError";
    this.status = status;
    this.diagnostics = diagnostics;
  }
}

async function netlifyRequest(
  path: string,
  token: string,
  init: RequestInit = {},
  action = "unknown",
  stage = "llamada a la API de Netlify",
) {
  const method = (init.method ?? "GET").toUpperCase();
  const endpoint = `https://api.netlify.com/api/v1${path}`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const diagnostics = makeDiagnostic({
      action, stage, endpoint, method,
      originalMessage: message,
    });
    throw new NetlifyApiError(message, 502, diagnostics);
  }

  const raw = await response.text();
  let data: any;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { message: raw };
  }

  if (!response.ok) {
    const message = typeof data?.message === "string"
      ? data.message
      : typeof data?.error === "string"
        ? data.error
        : `Netlify respondió HTTP ${response.status} ${response.statusText}.`;
    const diagnostics = makeDiagnostic({
      action,
      stage,
      endpoint,
      method,
      httpStatus: response.status,
      statusText: response.statusText,
      originalMessage: message,
      responseBody: raw,
      requestId: response.headers.get("x-nf-request-id")
        || response.headers.get("x-request-id")
        || response.headers.get("cf-ray"),
    });
    throw new NetlifyApiError(message, response.status, diagnostics);
  }
  return data;
}

async function sha1(value: string) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method !== "POST") {
    return diagnosticError(
      "Método no permitido.",
      405,
      makeDiagnostic({
        service: "Supabase",
        action: "unknown",
        stage: "validar método HTTP entrante",
        endpoint: "/functions/v1/netlify-deploy",
        method: req.method,
        httpStatus: 405,
        originalMessage: "La función solo acepta POST.",
      }),
    );
  }

  const serviceKey = Deno.env.get("depof_service_role_key") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const suppliedKey = req.headers.get("apikey");
  if (!serviceKey || suppliedKey !== serviceKey) {
    return diagnosticError(
      "No autorizado.",
      401,
      makeDiagnostic({
        service: "Supabase",
        action: "unknown",
        stage: "validar la credencial interna de Supabase",
        endpoint: "/functions/v1/netlify-deploy",
        method: "POST",
        httpStatus: 401,
        originalMessage: "La función rechazó la credencial interna. No se registra ni muestra su valor.",
      }),
    );
  }

  const token = Deno.env.get("NETLIFY_ACCESS_TOKEN");
  if (!token) {
    return diagnosticError(
      "Falta NETLIFY_ACCESS_TOKEN en los secretos de Supabase.",
      503,
      makeDiagnostic({
        service: "Supabase",
        action: "unknown",
        stage: "leer el secreto NETLIFY_ACCESS_TOKEN",
        endpoint: "Supabase Edge Function Secrets",
        method: "ENV",
        httpStatus: 503,
        originalMessage: "La variable NETLIFY_ACCESS_TOKEN no está configurada.",
      }),
    );
  }

  let action = "unknown";
  let stage = "leer y validar la solicitud";
  try {
    const input = await req.json();
    action = typeof input?.action === "string" ? input.action : "unknown";

    if (action === "deploy") {
      const siteName = input.siteName;
      const html = input.html;

      stage = "validar el nombre del sitio";
      if (typeof siteName !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(siteName)) {
        return diagnosticError("Nombre de sitio no válido.", 400, makeDiagnostic({
          action, stage, endpoint: "/functions/v1/netlify-deploy", method: "POST",
          httpStatus: 400, originalMessage: "siteName no cumple el formato permitido.",
        }));
      }

      stage = "validar el HTML";
      if (typeof html !== "string" || !html.trim() || new TextEncoder().encode(html).byteLength > 8 * 1024 * 1024) {
        return diagnosticError("El HTML está vacío o supera el límite de 8 MB.", 400, makeDiagnostic({
          action, stage, endpoint: "/functions/v1/netlify-deploy", method: "POST",
          httpStatus: 400, originalMessage: "El HTML está vacío o supera 8 MB.",
        }));
      }

      let site: any;
      stage = "crear el sitio en Netlify";
      try {
        site = await netlifyRequest("/sites", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: siteName }),
        }, action, stage);
      } catch (error) {
        if (!(error instanceof NetlifyApiError) || (error.status !== 422 && error.status !== 409)) throw error;
        let accountsChecked = 0;
        stage = "buscar el sitio existente entre los sitios propios";
        const sitesEndpoint = `/sites?name=${encodeURIComponent(siteName)}&filter=all&per_page=100`;
        const existingSites = await netlifyRequest(sitesEndpoint, token, {}, action, stage);
        site = Array.isArray(existingSites)
          ? existingSites.find((candidate: any) => candidate?.name === siteName && typeof candidate?.id === "string")
          : undefined;

        if (!site) {
          stage = "obtener los equipos accesibles de la cuenta de Netlify";
          const accounts = await netlifyRequest("/accounts", token, {}, action, stage);
          if (!Array.isArray(accounts)) {
            throw new NetlifyApiError(
              "Netlify no devolvió una lista válida de equipos.",
              502,
              makeDiagnostic({
                action, stage, endpoint: "https://api.netlify.com/api/v1/accounts",
                method: "GET", httpStatus: 502,
                originalMessage: "La respuesta de /accounts no es una lista.",
              }),
            );
          }

          accountsChecked = accounts.length;
          for (const account of accounts) {
            if (typeof account?.slug !== "string" || !account.slug) continue;
            stage = `buscar el sitio existente en el equipo ${account.slug}`;
            const accountSitesEndpoint = `/${encodeURIComponent(account.slug)}/sites?name=${encodeURIComponent(siteName)}&per_page=100&page=1`;
            const accountSites = await netlifyRequest(accountSitesEndpoint, token, {}, action, stage);
            const match = Array.isArray(accountSites)
              ? accountSites.find((candidate: any) => candidate?.name === siteName && typeof candidate?.id === "string")
              : undefined;
            if (match) {
              site = match;
              break;
            }
          }
        }

        if (!site) {
          throw new NetlifyApiError(
            "Netlify indicó que el nombre ya existe, pero no se encontró en los sitios propios ni en los equipos accesibles por este token. Puede estar reservado o pertenecer a otra cuenta.",
            409,
            makeDiagnostic({
              action,
              stage: "finalizar la búsqueda del sitio existente",
              endpoint: "https://api.netlify.com/api/v1/accounts y rutas de sitios por equipo",
              method: "GET",
              httpStatus: 409,
              statusText: "Conflict",
              originalMessage: "No se encontró un sitio con el nombre exacto entre los sitios propios ni los equipos accesibles.",
              responseBody: JSON.stringify({ requestedName: siteName, matchingSiteFound: false, accountsChecked }),
            }),
          );
        }
      }

      stage = "validar la respuesta de creación o búsqueda del sitio";
      if (typeof site?.id !== "string") {
        throw new NetlifyApiError("Netlify no devolvió el identificador del sitio.", 502, makeDiagnostic({
          action, stage, endpoint: "/sites", method: "POST", httpStatus: 502,
          originalMessage: "La respuesta de Netlify no contiene un id de sitio.",
        }));
      }

      stage = "crear el despliegue en Netlify";
      const hash = await sha1(html);
      const deploy = await netlifyRequest(`/sites/${encodeURIComponent(site.id)}/deploys`, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: { "/index.html": hash } }),
      }, action, stage);

      stage = "validar la respuesta de creación del despliegue";
      if (typeof deploy?.id !== "string") {
        throw new NetlifyApiError("Netlify no devolvió el identificador del despliegue.", 502, makeDiagnostic({
          action, stage, endpoint: `/sites/${encodeURIComponent(site.id)}/deploys`, method: "POST",
          httpStatus: 502, originalMessage: "La respuesta de Netlify no contiene un id de despliegue.",
        }));
      }

      const required = Array.isArray(deploy.required) ? deploy.required : [];
      if (required.includes(hash)) {
        stage = "subir index.html al despliegue";
        const uploadEndpoint = `https://api.netlify.com/api/v1/deploys/${encodeURIComponent(deploy.id)}/files/index.html`;
        let upload: Response;
        try {
          upload = await fetch(uploadEndpoint, {
            method: "PUT",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
            body: html,
            signal: AbortSignal.timeout(30000),
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          throw new NetlifyApiError(message, 502, makeDiagnostic({
            action, stage, endpoint: uploadEndpoint, method: "PUT", originalMessage: message,
          }));
        }
        if (!upload.ok) {
          const detail = await upload.text();
          const message = detail || `Netlify rechazó index.html (HTTP ${upload.status} ${upload.statusText}).`;
          throw new NetlifyApiError(message, upload.status, makeDiagnostic({
            action, stage, endpoint: uploadEndpoint, method: "PUT",
            httpStatus: upload.status, statusText: upload.statusText,
            originalMessage: message, responseBody: detail,
            requestId: upload.headers.get("x-nf-request-id") || upload.headers.get("x-request-id") || upload.headers.get("cf-ray"),
          }));
        }
      }

      return json({
        siteId: site.id,
        deployId: deploy.id,
        url: site.ssl_url || site.url || `https://${siteName}.netlify.app`,
      }, 201);
    }

    if (action === "status") {
      stage = "validar los identificadores del despliegue";
      if (typeof input.siteId !== "string" || typeof input.deployId !== "string") {
        return diagnosticError("Identificadores de publicación no válidos.", 400, makeDiagnostic({
          action, stage, endpoint: "/functions/v1/netlify-deploy", method: "POST",
          httpStatus: 400, originalMessage: "siteId o deployId no tienen el formato esperado.",
        }));
      }

      stage = "consultar el estado del despliegue en Netlify";
      const deploy = await netlifyRequest(`/deploys/${encodeURIComponent(input.deployId)}`, token, {}, action, stage);
      return json({
        state: typeof deploy.state === "string" ? deploy.state : "processing",
        url: typeof deploy.ssl_url === "string" ? deploy.ssl_url : deploy.url,
        errorMessage: typeof deploy.error_message === "string" ? deploy.error_message : undefined,
      });
    }

    return diagnosticError("Acción no válida.", 400, makeDiagnostic({
      action, stage: "validar la acción solicitada",
      endpoint: "/functions/v1/netlify-deploy", method: "POST",
      httpStatus: 400, originalMessage: "La acción debe ser deploy o status.",
    }));
  } catch (error) {
    if (error instanceof NetlifyApiError) {
      return diagnosticError(error.message, error.status, error.diagnostics);
    }
    const message = error instanceof Error ? error.message : String(error);
    return diagnosticError(message, 500, makeDiagnostic({
      action, stage, endpoint: "/functions/v1/netlify-deploy", method: "POST",
      httpStatus: 500, originalMessage: message,
    }));
  }
});
