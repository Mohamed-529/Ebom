/** Runtime config served at /config.json so the console auto-connects when FastAPI is running. */
export interface Config {
  voiceUrl: string;
  dashboardUrl: string;
  region: string;
  sttLanguage: string;
  voiceBackend: "webspeech" | "assemblyai";
  archivedIncidentId: string;
  replay: boolean;
  cascadeEnabled: boolean;
  local: boolean;
  localPasscode: string;
}

const DEFAULTS: Config = {
  voiceUrl: "",
  dashboardUrl: "",
  region: "local",
  sttLanguage: "en-IN",
  voiceBackend: "webspeech",
  archivedIncidentId: "",
  cascadeEnabled: false,
  replay: false,
  local: false,
  localPasscode: "",
};

let cached: Config | null = null;

export async function loadConfig(): Promise<Config> {
  if (cached) return cached;
  const params = new URLSearchParams(window.location.search);
  let fetched: Partial<Config> = {};
  try {
    const resp = await fetch("/config.json", { cache: "no-store" });
    const ct = resp.headers.get("content-type") ?? "";
    if (resp.ok && ct.includes("application/json")) {
      fetched = (await resp.json()) as Partial<Config>;
    }
  } catch {
    /* Backend offline: gracefully fall back to offline replay mode */
  }
  const env = import.meta.env as Record<string, string | undefined>;
  const lang = params.get("lang");
  cached = {
    ...DEFAULTS,
    ...fetched,
    ...(lang ? { sttLanguage: lang } : {}),
    voiceUrl: fetched.voiceUrl || env.VITE_VOICE_URL || "",
    dashboardUrl: fetched.dashboardUrl || env.VITE_DASHBOARD_URL || "",
    replay: params.get("replay") === "1" || env.VITE_REPLAY === "1",
  };
  return cached;
}

export function trimSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}
