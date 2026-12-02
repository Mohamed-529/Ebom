import type { Api } from "../api";
import type { Config } from "../config";
import { trimSlash } from "../config";
import { AssemblyAITransport } from "./assemblyai";
import type { SttChoice } from "./stt";
import type { VoiceTransport } from "./transport";

export type VoiceBackend = "webspeech" | "assemblyai";

export function chooseBackend(config: Config): VoiceBackend {
  const q = new URLSearchParams(window.location.search).get("voice");
  if (q === "webspeech" || q === "assemblyai") return q;
  return config.voiceBackend === "assemblyai" ? "assemblyai" : "webspeech";
}

/** Build the full-duplex voice transport for AssemblyAI sessions. */
export function makeTransport(_backend: VoiceBackend, _api: Api, config: Config, _stt: SttChoice, passcode: () => string): VoiceTransport {
  const voice = trimSlash(config.voiceUrl);
  const headers = () => ({ "content-type": "application/json", "x-aegisops-passcode": passcode() });
  return new AssemblyAITransport(
    async () => {
      const resp = await fetch(`${voice}/assemblyai/token`, { method: "POST", headers: headers(), body: "{}" });
      if (!resp.ok) throw new Error(`token: ${resp.status}`);
      return (await resp.json()) as { token: string };
    },
    async (name, args, ctx) => {
      const resp = await fetch(`${voice}/tools/${name}`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          incident_id: ctx.incidentId,
          session_id: ctx.sessionId,
          args,
          transcript: ctx.transcript,
          confidence: ctx.confidence,
          channel: ctx.typed ? "typed" : "assemblyai",
        }),
      });
      return (await resp.json()) as { ok: boolean; result: unknown; tool_events: never[]; evidence: never[] };
    },
  );
}
