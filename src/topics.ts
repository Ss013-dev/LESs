// Temas: crear el mapa con la IA, hacer el diagnóstico y consultar el progreso.

import { generateJSON } from "./ai";
import { HttpError } from "./http";
import {
  DIAGNOSTIC_SCHEMA,
  MAP_SCHEMA,
  diagnosticPrompt,
  mapPrompt,
  validateDiagnostic,
  validateMap,
  type MapResult,
} from "./prompts";

export type TopicRow = {
  id: number;
  title: string;
  goal: string;
  overview: string;
  status: "diagnostico" | "activo";
  diagnostic_questions: string;
  diagnostic_feedback: string;
  created_at: string;
};

export type ConceptRow = {
  id: number;
  topic_id: number;
  position: number;
  title: string;
  summary: string;
  prerequisites: string;
  status: "sin_ver" | "conocido" | "en_progreso" | "dominado";
  explained: number;
  applied: number;
  connected: number;
  reviews_passed: number;
  notes: string;
  updated_at: string;
};

function parseList<T>(text: string): T[] {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export async function listTopics(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT t.id, t.title, t.status, t.created_at,
            COUNT(c.id) AS total,
            COALESCE(SUM(c.status = 'conocido'), 0) AS known,
            COALESCE(SUM(c.status = 'en_progreso'), 0) AS in_progress,
            COALESCE(SUM(c.status = 'dominado'), 0) AS mastered
       FROM topics t LEFT JOIN concepts c ON c.topic_id = t.id
      GROUP BY t.id
      ORDER BY t.id DESC`,
  ).all();
  return results;
}

export async function createTopic(env: Env, title: string, goal: string) {
  const prompt = mapPrompt(title, goal);
  const map: MapResult = await generateJSON(env, {
    system: prompt.system,
    messages: [{ role: "user", content: prompt.user }],
    schema: MAP_SCHEMA,
    validate: validateMap,
    reasoning: "medium",
    temperature: 0.5,
    maxTokens: 5000,
  });

  // Un solo batch: si algo falla, D1 deshace todo y no quedan temas a medias.
  const insertConcept = env.DB.prepare(
    `INSERT INTO concepts (topic_id, position, title, summary, prerequisites)
     VALUES ((SELECT MAX(id) FROM topics), ?, ?, ?, ?)`,
  );
  const results = await env.DB.batch<{ id: number }>([
    env.DB.prepare("INSERT INTO topics (title, goal, overview, diagnostic_questions) VALUES (?, ?, ?, ?) RETURNING id").bind(
      title,
      goal,
      map.overview,
      JSON.stringify(map.questions),
    ),
    ...map.concepts.map((c, i) => insertConcept.bind(i + 1, c.title, c.summary, JSON.stringify(c.prerequisites))),
  ]);
  const id = results[0].results[0]?.id;
  if (!id) throw new HttpError(500, "No pude guardar el tema.");
  return getTopic(env, id);
}

async function requireTopic(env: Env, id: number): Promise<TopicRow> {
  const topic = await env.DB.prepare("SELECT * FROM topics WHERE id = ?").bind(id).first<TopicRow>();
  if (!topic) throw new HttpError(404, "Ese tema no existe.");
  return topic;
}

/** Siguiente concepto sugerido: el primero sin ver cuyos requisitos ya se trabajaron. */
export function recommendConcept(
  concepts: { id: number; position: number; status: string; prerequisites: number[]; openSessionId: number | null }[],
): number | null {
  const open = concepts.find((c) => c.openSessionId !== null);
  if (open) return open.id;
  const byPosition = new Map(concepts.map((c) => [c.position, c]));
  const ready = concepts.find(
    (c) => c.status === "sin_ver" && c.prerequisites.every((p) => (byPosition.get(p)?.status ?? "sin_ver") !== "sin_ver"),
  );
  return ready?.id ?? concepts.find((c) => c.status === "sin_ver")?.id ?? null;
}

export async function getTopic(env: Env, id: number) {
  const topic = await requireTopic(env, id);
  const [conceptsResult, sessionsResult] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM concepts WHERE topic_id = ? ORDER BY position").bind(id),
    env.DB.prepare(
      `SELECT s.concept_id,
              MAX(CASE WHEN s.stage != 'cerrada' THEN s.id END) AS open_id,
              SUM(s.stage = 'cerrada') AS done
         FROM sessions s JOIN concepts c ON c.id = s.concept_id
        WHERE c.topic_id = ?
        GROUP BY s.concept_id`,
    ).bind(id),
  ]);
  const sessionInfo = new Map(
    (sessionsResult.results as { concept_id: number; open_id: number | null; done: number }[]).map((s) => [
      s.concept_id,
      s,
    ]),
  );
  const concepts = (conceptsResult.results as ConceptRow[]).map((c) => ({
    id: c.id,
    position: c.position,
    title: c.title,
    summary: c.summary,
    prerequisites: parseList<number>(c.prerequisites),
    status: c.status,
    explained: c.explained === 1,
    applied: c.applied === 1,
    connected: c.connected === 1,
    reviewsPassed: c.reviews_passed,
    openSessionId: sessionInfo.get(c.id)?.open_id ?? null,
    sessionsDone: sessionInfo.get(c.id)?.done ?? 0,
  }));

  return {
    id: topic.id,
    title: topic.title,
    goal: topic.goal,
    overview: topic.overview,
    status: topic.status,
    questions:
      topic.status === "diagnostico"
        ? parseList<{ question: string }>(topic.diagnostic_questions).map((q) => q.question)
        : [],
    feedback: topic.diagnostic_feedback,
    concepts,
    recommendedId: topic.status === "activo" ? recommendConcept(concepts) : null,
  };
}

export async function submitDiagnostic(env: Env, id: number, answers: string[]) {
  const topic = await requireTopic(env, id);
  if (topic.status !== "diagnostico") throw new HttpError(409, "El diagnóstico de este tema ya se hizo.");
  const questions = parseList<{ question: string }>(topic.diagnostic_questions);
  if (answers.length !== questions.length) throw new HttpError(400, "Responde todas las preguntas (puedes escribir «no sé»).");

  const { results } = await env.DB.prepare("SELECT position, title, summary FROM concepts WHERE topic_id = ? ORDER BY position")
    .bind(id)
    .all<{ position: number; title: string; summary: string }>();
  const prompt = diagnosticPrompt(
    topic.title,
    results,
    questions.map((q, i) => ({ question: q.question, answer: answers[i] })),
  );
  const result = await generateJSON(env, {
    system: prompt.system,
    messages: [{ role: "user", content: prompt.user }],
    schema: DIAGNOSTIC_SCHEMA,
    validate: (value) => validateDiagnostic(value, results.length),
    reasoning: "medium",
    temperature: 0.3,
  });

  const statements = [
    ...result.notes.map((n) =>
      env.DB.prepare("UPDATE concepts SET notes = ?, updated_at = datetime('now') WHERE topic_id = ? AND position = ?").bind(
        `Diagnóstico: ${n.note}`,
        id,
        n.concept,
      ),
    ),
    ...result.known.map((position) =>
      env.DB.prepare(
        "UPDATE concepts SET status = 'conocido', updated_at = datetime('now') WHERE topic_id = ? AND position = ? AND status = 'sin_ver'",
      ).bind(id, position),
    ),
    env.DB.prepare("UPDATE topics SET status = 'activo', diagnostic_feedback = ? WHERE id = ?").bind(result.feedback, id),
  ];
  await env.DB.batch(statements);
  return getTopic(env, id);
}

export async function skipDiagnostic(env: Env, id: number) {
  const topic = await requireTopic(env, id);
  if (topic.status === "diagnostico") {
    await env.DB.prepare("UPDATE topics SET status = 'activo' WHERE id = ?").bind(id).run();
  }
  return getTopic(env, id);
}

export async function deleteTopic(env: Env, id: number) {
  const result = await env.DB.prepare("DELETE FROM topics WHERE id = ?").bind(id).run();
  if (result.meta.changes === 0) throw new HttpError(404, "Ese tema no existe.");
  return { ok: true };
}
