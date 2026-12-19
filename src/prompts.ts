// Instrucciones para la IA. Aquí vive el "método": cómo aprendes y cómo debe enseñarte.
// Si quieres ajustar el tono o el ciclo de aprendizaje, este es el archivo a tocar.

import { isRecord } from "./http";

export const PERFIL = `Perfil del estudiante (tenlo presente siempre):
- Es muy curioso, pero suele aprender muchas cosas con poca profundidad. Le pasa que pierde el interés y salta a otro tema, que cree haber entendido algo que luego no sabría explicar, y que olvida con el tiempo.
- Aprende haciendo: ejemplos prácticos que lo enganchen y situaciones donde pueda usar el concepto. El pseudocódigo le funcionó muy bien.
- Prefiere pensar primero y asociar con lo que ya sabe; la explicación viene después.
- Le aburren los textos largos, la teoría suelta y los conceptos amplios sin una introducción previa.
- No sabe programar. Si un ejemplo necesita código, usa pseudocódigo en español, corto y comentado.
- Le aburre lo demasiado básico. No repitas lo que ya sabe.
- Para él, entender a fondo es: explicarlo con sus palabras, aplicarlo, recordarlo con el tiempo y cruzarlo con otras ideas y teorías.`;

const ESTILO = `Reglas de estilo:
- Escribe en español neutro, tuteando, con frases cortas y claras.
- Sé breve: como máximo unas 150 palabras por mensaje, sin contar el pseudocódigo.
- Una sola pregunta o tarea por mensaje. Ponla al final y en negrita.
- Usa ejemplos concretos y cotidianos antes que definiciones.
- Usa Markdown simple: negritas, listas cortas y bloques de código para pseudocódigo. Sin tablas ni títulos.
- No adules ni rellenes ("¡Excelente pregunta!"). Si algo está mal, dilo con claridad y amabilidad.
- No inventes cosas sobre él: lo único que sabes de su historia es el mapa, las observaciones y esta conversación.
- Responde SOLO con el objeto JSON pedido, sin texto fuera de él.`;

// ---------- Validación de las respuestas ----------

function str(value: unknown, max = 6000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed.slice(0, max);
}

function optStr(value: unknown, max = 600): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function intList(value: unknown, min: number, max: number): number[] {
  if (!Array.isArray(value)) return [];
  const numbers = value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= min && n <= max);
  return [...new Set(numbers)].sort((a, b) => a - b);
}

function bool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

// ---------- Mapa del tema y preguntas de diagnóstico ----------

export type MapResult = {
  overview: string;
  concepts: { title: string; summary: string; prerequisites: number[] }[];
  questions: { question: string; concepts: number[] }[];
};

export const MAP_SCHEMA = {
  type: "object",
  properties: {
    overview: { type: "string" },
    concepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          prerequisites: { type: "array", items: { type: "integer" } },
        },
        required: ["title", "summary", "prerequisites"],
      },
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          concepts: { type: "array", items: { type: "integer" } },
        },
        required: ["question", "concepts"],
      },
    },
  },
  required: ["overview", "concepts", "questions"],
};

export function mapPrompt(title: string, goal: string) {
  return {
    system: `${PERFIL}\n\nEres un diseñador de rutas de aprendizaje. Vas a armar el mapa de un tema para este estudiante. Escribe en español y responde SOLO con el objeto JSON pedido.`,
    user: `Tema: ${title}
Lo que quiere lograr o lo que ya sabe: ${goal || "(no lo dijo)"}

Devuelve un JSON con:
- "overview": introducción al tema en 3 o 4 frases, con un ejemplo práctico de para qué sirve. Es lo primero que leerá, así que debe dar ganas de seguir.
- "concepts": entre 8 y 12 conceptos, ordenados de la base a lo avanzado. El mapa debe llegar a profundidad real (cómo funciona por dentro, no solo qué es) y estar al día: si el tema tiene herramientas actuales que él usaría, inclúyelas y explica cómo funcionan por dentro. Ajusta el mapa a su objetivo. Cada concepto con:
  - "title": nombre corto, máximo 6 palabras.
  - "summary": una frase de máximo 25 palabras que diga qué va a poder entender o hacer.
  - "prerequisites": números (empezando en 1) de conceptos anteriores que conviene ver antes. Solo números menores que el suyo.
- "questions": entre 4 y 6 preguntas de diagnóstico para saber qué ya sabe, desde lo básico hasta lo avanzado. Deben ser situaciones prácticas ("¿qué pasaría si...?", "¿cómo harías...?"), no definiciones de memoria. Deben poder responderse en 2 o 3 frases con palabras normales, sin saber programar ni usar fórmulas: lo que importa es si entiende la idea. Cada una con:
  - "question": la pregunta.
  - "concepts": números de los conceptos que evalúa.`,
  };
}

export function validateMap(value: unknown): MapResult | null {
  if (!isRecord(value)) return null;
  const overview = str(value.overview, 1500);
  if (!overview || !Array.isArray(value.concepts) || !Array.isArray(value.questions)) return null;

  const concepts: MapResult["concepts"] = [];
  for (const raw of value.concepts.slice(0, 15)) {
    if (!isRecord(raw)) return null;
    const title = str(raw.title, 80);
    const summary = str(raw.summary, 300);
    if (!title || !summary) return null;
    const position = concepts.length + 1;
    concepts.push({ title, summary, prerequisites: intList(raw.prerequisites, 1, position - 1) });
  }
  if (concepts.length < 3) return null;

  const questions: MapResult["questions"] = [];
  for (const raw of value.questions.slice(0, 8)) {
    if (!isRecord(raw)) continue;
    const question = str(raw.question, 600);
    if (question) questions.push({ question, concepts: intList(raw.concepts, 1, concepts.length) });
  }
  if (questions.length === 0) return null;
  return { overview, concepts, questions };
}

// ---------- Evaluación del diagnóstico ----------

export type DiagnosticResult = {
  known: number[];
  notes: { concept: number; note: string }[];
  feedback: string;
};

export const DIAGNOSTIC_SCHEMA = {
  type: "object",
  properties: {
    known: { type: "array", items: { type: "integer" } },
    notes: {
      type: "array",
      items: {
        type: "object",
        properties: { concept: { type: "integer" }, note: { type: "string" } },
        required: ["concept", "note"],
      },
    },
    feedback: { type: "string" },
  },
  required: ["known", "notes", "feedback"],
};

export function diagnosticPrompt(
  title: string,
  concepts: { position: number; title: string; summary: string }[],
  answered: { question: string; answer: string }[],
) {
  const conceptList = concepts.map((c) => `${c.position}. ${c.title}: ${c.summary}`).join("\n");
  const qa = answered
    .map((item, i) => `Pregunta ${i + 1}: ${item.question}\nRespuesta: ${item.answer || "(vacía)"}`)
    .join("\n\n");
  return {
    system: `${PERFIL}\n\nEres un evaluador justo y exigente. Decides qué conceptos ya domina el estudiante a partir de sus respuestas a un diagnóstico. Escribe en español y responde SOLO con el objeto JSON pedido.`,
    user: `Tema: ${title}

Conceptos del mapa:
${conceptList}

Respuestas del diagnóstico:
${qa}

Reglas:
- Un concepto es "conocido" solo si alguna respuesta muestra que lo entiende de verdad: explica el porqué o lo aplica bien. Usar el término correcto sin explicarlo no basta.
- Las respuestas deben cubrir lo esencial del resumen del concepto, no solo una parte. Si solo cubren una parte, anótalo en "notes" pero no lo marques como conocido.
- Si una respuesta está vacía o dice "no sé", los conceptos de esa pregunta no son conocidos.
- Ante la duda, no lo marques como conocido: es mejor repasar algo que saltarse una base.

Devuelve un JSON con:
- "known": números de los conceptos que ya domina.
- "notes": observaciones cortas, cada una {"concept": número, "note": "lo que sabe o lo que le falta, máximo 20 palabras"}. Solo para conceptos sobre los que las respuestas dicen algo.
- "feedback": 2 o 3 frases para el estudiante, hablándole de tú: qué ya sabe, por dónde conviene empezar y por qué.`,
  };
}

export function validateDiagnostic(value: unknown, conceptCount: number): DiagnosticResult | null {
  if (!isRecord(value)) return null;
  const feedback = str(value.feedback, 1200);
  if (!feedback) return null;
  const notes: DiagnosticResult["notes"] = [];
  if (Array.isArray(value.notes)) {
    for (const raw of value.notes) {
      if (!isRecord(raw)) continue;
      const concept = Number(raw.concept);
      const note = str(raw.note, 300);
      if (Number.isInteger(concept) && concept >= 1 && concept <= conceptCount && note) notes.push({ concept, note });
    }
  }
  return { known: intList(value.known, 1, conceptCount), notes, feedback };
}

// ---------- Tutor: el ciclo de cada concepto ----------

export type Stage = "reto" | "ejercicio" | "explicar" | "cruce" | "cerrada";
export type TutorStep = "abrir" | Exclude<Stage, "cerrada">;

export const NEXT_STAGE: Record<Exclude<Stage, "cerrada">, Stage> = {
  reto: "ejercicio",
  ejercicio: "explicar",
  explicar: "cruce",
  cruce: "cerrada",
};

/** Mensajes del estudiante por etapa antes de que el tutor deba avanzar sí o sí. */
export const MAX_ATTEMPTS: Record<Exclude<Stage, "cerrada">, number> = {
  reto: 2,
  ejercicio: 3,
  explicar: 2,
  cruce: 1,
};

export type TutorContext = {
  topic: { title: string; overview: string };
  concepts: { position: number; title: string; status: string }[];
  concept: { position: number; title: string; summary: string; notes: string };
  /** Conceptos que ya conoce o trabajó, de cualquier tema. Sirven para ejemplos y cruces. */
  known: { id: number; title: string; topic: string }[];
  nextConcept: string | null;
};

export type TutorReply = {
  mensaje: string;
  avanzar: boolean;
  logrado: boolean;
  huecos: string;
  conexionValida: boolean;
  conexionCon: string;
  conexionConceptoId: number | null;
  conexionDescripcion: string;
  resumen: string;
};

const STATUS_LABEL: Record<string, string> = {
  sin_ver: "sin ver",
  conocido: "ya lo sabía",
  en_progreso: "en progreso",
  dominado: "dominado",
};

function contextBlock(ctx: TutorContext): string {
  const map = ctx.concepts
    .map((c) => `${c.position}. ${c.title} [${STATUS_LABEL[c.status] ?? c.status}]`)
    .join("\n");
  const known = ctx.known.length
    ? ctx.known.map((k) => `[id ${k.id}] ${k.title} (tema: ${k.topic})`).join("\n")
    : "(todavía ninguno)";
  return `Tema: ${ctx.topic.title}
Introducción del tema: ${ctx.topic.overview}

Mapa del tema:
${map}

Concepto de esta sesión: ${ctx.concept.position}. ${ctx.concept.title}: ${ctx.concept.summary}
Observaciones previas sobre el estudiante en este concepto: ${ctx.concept.notes || "ninguna"}

Conceptos que ya conoce o trabajó (para ejemplos y cruces):
${known}`;
}

function attemptLine(attempt: number, max: number): string {
  return attempt >= max
    ? `Este es su intento ${attempt} y es el ÚLTIMO de esta etapa: debes avanzar.`
    : `Este es su intento ${attempt} de ${max} en esta etapa.`;
}

const QUESTION_RULE =
  "Si en vez de responder hace una pregunta, respóndela en breve y vuelve a plantear la tarea actual con \"avanzar\": false (salvo que sea el último intento).";

const DECIDE_FIRST =
  'Decide primero "avanzar" y escribe el "mensaje" de acuerdo con esa decisión. Si el mensaje incluye la tarea de la siguiente etapa, "avanzar" DEBE ser true.';

function stageInstructions(step: TutorStep, attempt: number, ctx: TutorContext): string {
  const max = step === "abrir" ? 0 : MAX_ATTEMPTS[step];
  switch (step) {
    case "abrir":
      return `Etapa: RETO INICIAL. Escribe el primer mensaje de la sesión.
1. Si el concepto se apoya en algo del mapa que ya vio, conéctalo en una frase.
2. Plantea una situación o problema práctico y concreto donde este concepto sea la clave. Algo cotidiano o del trabajo que despierte curiosidad.
3. NO expliques el concepto todavía. Pídele que piense cómo cree que funciona o cómo lo resolvería, y a qué se le parece de lo que ya sabe.
Devuelve {"mensaje": "..."}.`;
    case "reto":
      return `Etapa: RESPUESTA AL RETO. El estudiante acaba de dar su idea sobre el reto. ${attemptLine(attempt, max)}
- Si muestra un intento real de pensar (aunque esté equivocado), o si es el último intento: empieza por lo que su idea tiene de acertado, corrige lo que falle y explica el concepto en breve con un ejemplo práctico que parta de lo que él dijo. Termina con UN ejercicio pequeño y concreto para aplicarlo: completar un pseudocódigo, predecir qué pasa en un caso, o elegir entre dos opciones y justificar. Debe resolverse en pocas líneas. "avanzar": true.
- Si respondió "no sé" o se fue por otro lado sin intentarlo, y no es el último intento: dale una pista concreta (una analogía con algo cotidiano) y pídele que lo intente otra vez. "avanzar": false.
- ${QUESTION_RULE}
- ${DECIDE_FIRST}
Devuelve {"avanzar": true o false, "mensaje": "..."}.`;
    case "ejercicio":
      return `Etapa: EJERCICIO. El estudiante respondió al ejercicio de aplicación. ${attemptLine(attempt, max)}
- Si es correcto en lo esencial: "logrado": true, "avanzar": true. Dile en una o dos frases qué hizo bien, en concreto, y menciona cualquier detalle menor por pulir. Después pídele que explique el concepto con sus propias palabras, como si se lo contara a un amigo que no sabe nada del tema, en 3 a 5 frases y sin copiar tu explicación.
- Si no es correcto y no es el último intento: "logrado": false, "avanzar": false. Señala dónde está el error sin dar la solución completa y dale una pista para que lo intente otra vez.
- Si no es correcto y es el último intento: "logrado": false, "avanzar": true. Muestra la solución paso a paso, en breve, y después pídele la explicación con sus palabras como arriba.
- ${QUESTION_RULE}
- ${DECIDE_FIRST}
Devuelve {"avanzar": true o false, "logrado": true o false, "mensaje": "..."}.`;
    case "explicar":
      return `Etapa: EXPLÍCALO CON TUS PALABRAS. El estudiante intentó explicar el concepto. ${attemptLine(attempt, max)}
Evalúa con exigencia: ¿se nota que entiende el porqué, o solo repite términos?
- Si es correcta y no le falta nada importante, o si es el último intento: "avanzar": true. "logrado": true solo si es correcta y sin huecos importantes. Dile qué parte de su explicación está especialmente bien y, si queda un hueco, acláralo en una o dos frases. Después pídele un CRUCE: que conecte este concepto con otra idea que ya conozca (de este tema, de la lista de conceptos que ya conoce, o de su vida o su trabajo). Sugiere 2 o 3 posibles conexiones como pistas, sin explicarlas, y pídele que elija una (u otra suya) y explique en qué se parecen o cómo se relacionan. Las pistas deben salir de conceptos del mapa que ya trabajó, de la lista de conceptos que ya conoce o de cosas cotidianas; no supongas conocimientos que no aparezcan ahí.
- Si le falta algo importante o tiene un error, y no es el último intento: "avanzar": false, "logrado": false. No le des la respuesta: hazle una pregunta concreta que lo lleve a notar el hueco.
- ${QUESTION_RULE}
- ${DECIDE_FIRST}
- En "huecos" anota, para tus notas internas, lo que le falta entender (máximo 25 palabras), o "" si nada.
Devuelve {"avanzar": true o false, "logrado": true o false, "huecos": "...", "mensaje": "..."}.`;
    case "cruce":
      return `Etapa: CRUCE Y CIERRE. El estudiante propuso una conexión entre este concepto y otra idea. Esta es la última respuesta de la sesión.
1. Evalúa la conexión: di qué tiene de cierto y corrige lo que no encaje. Profundízala con una similitud o diferencia interesante que él no haya mencionado.
2. Si su mensaje no contiene ninguna conexión (una pregunta, "no sé"...), responde lo que haga falta y propón tú una conexión breve; en ese caso "conexion_valida": false.
3. Cierra con las 3 ideas clave de la sesión en una lista corta.
4. Termina con una pregunta abierta y curiosa que conecte con ${ctx.nextConcept ? `el siguiente concepto del mapa ("${ctx.nextConcept}")` : "algo que dé ganas de seguir explorando el tema"}. Aclara que no hace falta responderla ahora.
Campos:
- "mensaje": todo lo anterior.
- "conexion_valida": true si él propuso una conexión con sentido, aunque necesite matices.
- "conexion_con": nombre corto de la idea con la que conectó, máximo 8 palabras.
- "conexion_concepto_id": si esa idea es uno de los conceptos de la lista marcados con [id N], pon N; si no, 0.
- "conexion_descripcion": la conexión en una frase de máximo 30 palabras.
- "resumen": para tus notas internas, qué entendió y qué le costó en la sesión, máximo 40 palabras.`;
  }
}

export function tutorSystem(step: TutorStep, attempt: number, ctx: TutorContext): string {
  return `${PERFIL}

Eres su tutor personal. Enseñas un concepto por sesión siguiendo este ciclo: reto práctico, él piensa primero, explicación breve, ejercicio, explicarlo con sus palabras, cruce con otra idea, cierre.

${ESTILO}

${contextBlock(ctx)}

${stageInstructions(step, attempt, ctx)}`;
}

/** Las decisiones van antes que "mensaje" para que el modelo decida primero y escriba en coherencia. */
export function tutorSchema(step: TutorStep): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  const add = (name: string, type: string) => {
    properties[name] = { type };
    required.push(name);
  };
  if (step === "reto" || step === "ejercicio" || step === "explicar") add("avanzar", "boolean");
  if (step === "ejercicio" || step === "explicar") add("logrado", "boolean");
  if (step === "explicar") add("huecos", "string");
  if (step === "cruce") add("conexion_valida", "boolean");
  add("mensaje", "string");
  if (step === "cruce") {
    add("conexion_con", "string");
    add("conexion_concepto_id", "integer");
    add("conexion_descripcion", "string");
    add("resumen", "string");
  }
  return { type: "object", properties, required };
}

export function validateTutor(value: unknown, step: TutorStep, knownIds: Set<number>): TutorReply | null {
  if (!isRecord(value)) return null;
  const mensaje = str(value.mensaje);
  if (!mensaje) return null;

  let avanzar = true;
  if (step === "reto" || step === "ejercicio" || step === "explicar") {
    const parsed = bool(value.avanzar);
    if (parsed === null) return null;
    avanzar = parsed;
  }
  const relatedId = Number(value.conexion_concepto_id);
  return {
    mensaje,
    avanzar,
    logrado: bool(value.logrado) ?? false,
    huecos: optStr(value.huecos, 300),
    conexionValida: bool(value.conexion_valida) ?? false,
    conexionCon: optStr(value.conexion_con, 120),
    conexionConceptoId: knownIds.has(relatedId) ? relatedId : null,
    conexionDescripcion: optStr(value.conexion_descripcion, 400),
    resumen: optStr(value.resumen, 500),
  };
}
