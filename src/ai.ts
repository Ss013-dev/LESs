// Llamadas al modelo de IA de Cloudflare con respuesta en JSON.
// Cada llamada suma sus neuronas a la tabla ai_usage para vigilar el cupo gratuito.

import { HttpError, isRecord } from "./http";

export const DAILY_FREE_NEURONS = 10_000;

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type JSONRequest<T> = {
  system: string;
  messages: ChatMessage[];
  schema: Record<string, unknown>;
  /** Devuelve el valor tipado o null si la respuesta no sirve. */
  validate: (value: unknown) => T | null;
  maxTokens?: number;
  temperature?: number;
  reasoning?: "low" | "medium" | "high";
};

type RunnableAI = { run(model: string, input: Record<string, unknown>): Promise<unknown> };

export function todayUTC(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export async function generateJSON<T>(env: Env, request: JSONRequest<T>): Promise<T> {
  const ai = env.AI as unknown as RunnableAI;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let result: unknown;
    try {
      result = await ai.run(env.MODEL, {
        messages: [{ role: "system", content: request.system }, ...request.messages],
        response_format: { type: "json_schema", json_schema: request.schema },
        reasoning_effort: request.reasoning ?? "low",
        max_tokens: request.maxTokens ?? 2000,
        temperature: request.temperature ?? 0.6,
      });
    } catch (error) {
      throw toFriendlyError(error);
    }
    await recordUsage(env, result);
    const parsed = extractJSON(result);
    const valid = parsed === undefined ? null : request.validate(parsed);
    if (valid !== null) return valid;
    console.warn("Respuesta de IA no válida, intento", attempt, JSON.stringify(result).slice(0, 2000));
  }
  throw new HttpError(502, "La IA devolvió una respuesta que no pude leer. Intenta de nuevo.", "ia_respuesta_invalida");
}

function toFriendlyError(error: unknown): HttpError {
  const message = error instanceof Error ? error.message : String(error);
  console.error("Error de Workers AI:", message);
  if (/4006|daily free allocation|neurons/i.test(message)) {
    return new HttpError(
      429,
      "Se acabó el cupo gratuito de IA de hoy. Se reinicia a medianoche UTC.",
      "cupo_agotado",
    );
  }
  return new HttpError(502, "La IA no respondió. Intenta de nuevo en un momento.", "ia_error");
}

async function recordUsage(env: Env, result: unknown): Promise<void> {
  const usage = isRecord(result) && isRecord(result.usage) ? result.usage : null;
  const neurons = usage && typeof usage.neurons === "number" ? usage.neurons : 0;
  try {
    await env.DB.prepare(
      `INSERT INTO ai_usage (day, neurons, calls) VALUES (?, ?, 1)
       ON CONFLICT (day) DO UPDATE SET neurons = neurons + excluded.neurons, calls = calls + 1`,
    )
      .bind(todayUTC(), neurons)
      .run();
  } catch (error) {
    // Registrar el uso no debe romper la respuesta al estudiante.
    console.error("No pude registrar el uso de IA:", error);
  }
}

/** Saca el texto de la respuesta, sea cual sea el formato que devuelva el modelo. */
export function extractText(result: unknown): string | Record<string, unknown> | undefined {
  if (typeof result === "string") return result;
  if (!isRecord(result)) return undefined;

  const choices = result.choices;
  if (Array.isArray(choices) && isRecord(choices[0]) && isRecord(choices[0].message)) {
    const content = choices[0].message.content;
    if (typeof content === "string") return content;
  }
  if (typeof result.response === "string") return result.response;
  if (isRecord(result.response)) return result.response;
  if (typeof result.output_text === "string") return result.output_text;
  if (Array.isArray(result.output)) {
    for (const item of result.output) {
      if (!isRecord(item) || !Array.isArray(item.content)) continue;
      for (const part of item.content) {
        if (isRecord(part) && typeof part.text === "string") return part.text;
      }
    }
  }
  return undefined;
}

export function extractJSON(result: unknown): unknown {
  const text = extractText(result);
  if (text === undefined) return undefined;
  if (typeof text !== "string") return text;
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

export async function usageToday(env: Env): Promise<{ day: string; neurons: number; calls: number; limit: number }> {
  const day = todayUTC();
  const row = await env.DB.prepare("SELECT neurons, calls FROM ai_usage WHERE day = ?")
    .bind(day)
    .first<{ neurons: number; calls: number }>();
  return { day, neurons: Math.round(row?.neurons ?? 0), calls: row?.calls ?? 0, limit: DAILY_FREE_NEURONS };
}
