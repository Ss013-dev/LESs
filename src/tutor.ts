// Sesiones del tutor: un concepto por sesión, recorriendo las etapas del ciclo.
// reto -> ejercicio -> explicar -> cruce -> cerrada

import { generateJSON, type ChatMessage } from "./ai";
import { HttpError } from "./http";
import {
  MAX_ATTEMPTS,
  NEXT_STAGE,
  tutorSchema,
  tutorSystem,
  validateTutor,
  type Stage,
  type TutorContext,
  type TutorReply,
  type TutorStep,
} from "./prompts";
import type { ConceptRow, TopicRow } from "./topics";

type SessionRow = {
  id: number;
  concept_id: number;
  stage: Stage;
  attempts: number;
  summary: string;
  started_at: string;
  ended_at: string | null;
};

// Primer mensaje fijo del estudiante: los modelos de chat esperan que la conversación empiece por él.
const START_MESSAGE: ChatMessage = { role: "user", content: "Empecemos con este concepto." };
const MAX_HISTORY = 24;
const MAX_NOTES = 1500;

/** Dominado = lo explicó, lo aplicó, lo conectó y pasó al menos dos repasos. */
export function computeStatus(c: { explained: number; applied: number; connected: number; reviews_passed: number }) {
  return c.explained && c.applied && c.connected && c.reviews_passed >= 2 ? "dominado" : "en_progreso";
}

export function appendNote(notes: string, note: string): string {
  const combined = notes ? `${notes}\n${note}` : note;
  return combined.length > MAX_NOTES ? combined.slice(combined.length - MAX_NOTES) : combined;
}

async function loadConcept(env: Env, conceptId: number) {
  const concept = await env.DB.prepare("SELECT * FROM concepts WHERE id = ?").bind(conceptId).first<ConceptRow>();
  if (!concept) throw new HttpError(404, "Ese concepto no existe.");
  const topic = await env.DB.prepare("SELECT * FROM topics WHERE id = ?").bind(concept.topic_id).first<TopicRow>();
  if (!topic) throw new HttpError(404, "Ese tema no existe.");
  return { concept, topic };
}

async function buildContext(env: Env, concept: ConceptRow, topic: TopicRow): Promise<TutorContext> {
  const [mapResult, knownResult] = await env.DB.batch([
    env.DB.prepare("SELECT id, position, title, status FROM concepts WHERE topic_id = ? ORDER BY position").bind(topic.id),
    env.DB.prepare(
      `SELECT c.id, c.title, t.title AS topic
         FROM concepts c JOIN topics t ON t.id = c.topic_id
        WHERE c.id != ? AND (c.status IN ('conocido', 'dominado') OR c.explained = 1)
        ORDER BY c.updated_at DESC
        LIMIT 40`,
    ).bind(concept.id),
  ]);
  const map = mapResult.results as { id: number; position: number; title: string; status: string }[];
  const next =
    map.find((c) => c.position > concept.position && c.status === "sin_ver") ??
    map.find((c) => c.id !== concept.id && c.status === "sin_ver");
  return {
    topic: { title: topic.title, overview: topic.overview },
    concepts: map.map(({ position, title, status }) => ({ position, title, status })),
    concept: { position: concept.position, title: concept.title, summary: concept.summary, notes: concept.notes },
    known: knownResult.results as TutorContext["known"],
    nextConcept: next?.title ?? null,
  };
}

async function askTutor(
  env: Env,
  step: TutorStep,
  attempt: number,
  ctx: TutorContext,
  messages: ChatMessage[],
): Promise<TutorReply> {
  const knownIds = new Set(ctx.known.map((k) => k.id));
  return generateJSON(env, {
    system: tutorSystem(step, attempt, ctx),
    messages: [START_MESSAGE, ...messages],
    schema: tutorSchema(step),
    validate: (value) => validateTutor(value, step, knownIds),
    maxTokens: 2500,
  });
}

export async function startSession(env: Env, conceptId: number) {
  const { concept, topic } = await loadConcept(env, conceptId);
  if (topic.status !== "activo") throw new HttpError(409, "Primero haz o salta el diagnóstico del tema.");

  const open = await env.DB.prepare("SELECT id FROM sessions WHERE concept_id = ? AND stage != 'cerrada' ORDER BY id DESC LIMIT 1")
    .bind(conceptId)
    .first<{ id: number }>();
  if (open) return getSession(env, open.id);

  const ctx = await buildContext(env, concept, topic);
  const reply = await askTutor(env, "abrir", 0, ctx, []);

  // Se guarda solo cuando la IA ya respondió, para no dejar sesiones vacías.
  const [created] = await env.DB.batch<{ id: number }>([
    env.DB.prepare("INSERT INTO sessions (concept_id, stage) VALUES (?, 'reto') RETURNING id").bind(conceptId),
    env.DB.prepare(
      "INSERT INTO messages (session_id, role, stage, content) VALUES ((SELECT MAX(id) FROM sessions), 'assistant', 'reto', ?)",
    ).bind(reply.mensaje),
    env.DB.prepare(
      "UPDATE concepts SET status = CASE WHEN status = 'dominado' THEN status ELSE 'en_progreso' END, updated_at = datetime('now') WHERE id = ?",
    ).bind(conceptId),
  ]);
  const id = created.results[0]?.id;
  if (!id) throw new HttpError(500, "No pude crear la sesión.");
  return getSession(env, id);
}

export async function getSession(env: Env, sessionId: number) {
  const session = await env.DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first<SessionRow>();
  if (!session) throw new HttpError(404, "Esa sesión no existe.");
  const { concept, topic } = await loadConcept(env, session.concept_id);
  const [messagesResult, nextResult] = await env.DB.batch([
    env.DB.prepare("SELECT id, role, content, created_at FROM messages WHERE session_id = ? ORDER BY id").bind(sessionId),
    env.DB.prepare(
      "SELECT id, title FROM concepts WHERE topic_id = ? AND status = 'sin_ver' AND id != ? ORDER BY (position < ?), position LIMIT 1",
    ).bind(topic.id, concept.id, concept.position),
  ]);
  const next = nextResult.results[0] as { id: number; title: string } | undefined;
  return {
    id: session.id,
    stage: session.stage,
    topic: { id: topic.id, title: topic.title },
    concept: {
      id: concept.id,
      position: concept.position,
      title: concept.title,
      summary: concept.summary,
      status: concept.status,
      explained: concept.explained === 1,
      applied: concept.applied === 1,
      connected: concept.connected === 1,
      reviewsPassed: concept.reviews_passed,
    },
    messages: messagesResult.results,
    next: next ?? null,
  };
}

export async function sendMessage(env: Env, sessionId: number, content: string) {
  const session = await env.DB.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first<SessionRow>();
  if (!session) throw new HttpError(404, "Esa sesión no existe.");
  if (session.stage === "cerrada") throw new HttpError(409, "Esta sesión ya terminó.");
  const stage = session.stage;

  const { concept, topic } = await loadConcept(env, session.concept_id);
  const ctx = await buildContext(env, concept, topic);
  const { results: history } = await env.DB.prepare("SELECT role, content FROM messages WHERE session_id = ? ORDER BY id")
    .bind(sessionId)
    .all<ChatMessage>();

  const attempt = session.attempts + 1;
  const reply = await askTutor(env, stage, attempt, ctx, [...history.slice(-MAX_HISTORY), { role: "user", content }]);

  // En el último intento las instrucciones obligan a avanzar; no se depende solo del campo "avanzar".
  const advance = reply.avanzar || attempt >= MAX_ATTEMPTS[stage];
  const nextStage: Stage = advance ? NEXT_STAGE[stage] : stage;

  const updated = { ...concept };
  if (stage === "ejercicio" && reply.logrado) updated.applied = 1;
  if (stage === "explicar" && advance && reply.logrado) updated.explained = 1;
  if (stage === "explicar" && reply.huecos) updated.notes = appendNote(updated.notes, `Huecos: ${reply.huecos}`);
  if (stage === "cruce" && reply.conexionValida) updated.connected = 1;
  if (stage === "cruce" && reply.resumen) updated.notes = appendNote(updated.notes, `Sesión: ${reply.resumen}`);

  const statements = [
    env.DB.prepare("INSERT INTO messages (session_id, role, stage, content) VALUES (?, 'user', ?, ?)").bind(sessionId, stage, content),
    env.DB.prepare("INSERT INTO messages (session_id, role, stage, content) VALUES (?, 'assistant', ?, ?)").bind(
      sessionId,
      stage,
      reply.mensaje,
    ),
    env.DB.prepare(
      `UPDATE sessions SET stage = ?, attempts = ?, summary = ?,
              ended_at = CASE WHEN ? = 'cerrada' THEN datetime('now') ELSE ended_at END
        WHERE id = ?`,
    ).bind(nextStage, advance ? 0 : attempt, stage === "cruce" ? reply.resumen : session.summary, nextStage, sessionId),
    env.DB.prepare(
      `UPDATE concepts SET applied = ?, explained = ?, connected = ?, notes = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?`,
    ).bind(updated.applied, updated.explained, updated.connected, updated.notes, computeStatus(updated), concept.id),
  ];
  if (stage === "cruce" && reply.conexionValida && reply.conexionCon) {
    statements.push(
      env.DB.prepare(
        "INSERT INTO connections (concept_id, related_concept_id, related_label, description) VALUES (?, ?, ?, ?)",
      ).bind(concept.id, reply.conexionConceptoId, reply.conexionCon, reply.conexionDescripcion),
    );
  }
  await env.DB.batch(statements);
  return getSession(env, sessionId);
}
