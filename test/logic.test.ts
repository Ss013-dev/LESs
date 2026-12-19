import { describe, expect, it } from "vitest";
import { extractJSON } from "../src/ai";
import { createSessionToken, sameSecret, verifySessionToken } from "../src/auth";
import { tutorSchema, validateDiagnostic, validateMap, validateTutor } from "../src/prompts";
import { recommendConcept } from "../src/topics";
import { appendNote, computeStatus } from "../src/tutor";
// @ts-expect-error: módulo JavaScript del navegador, sin tipos.
import { renderMarkdown } from "../public/markdown.js";

describe("sesión", () => {
  it("acepta un token propio y vigente", async () => {
    const token = await createSessionToken("clave-de-prueba-larga");
    expect(await verifySessionToken(token, "clave-de-prueba-larga")).toBe(true);
  });

  it("rechaza tokens con otra clave, vencidos o alterados", async () => {
    const now = Date.now();
    const token = await createSessionToken("clave-de-prueba-larga", now);
    expect(await verifySessionToken(token, "otra-clave-distinta")).toBe(false);
    expect(await verifySessionToken(token, "clave-de-prueba-larga", now + 31 * 24 * 3600 * 1000)).toBe(false);
    const [v, exp, sig] = token.split(".");
    expect(await verifySessionToken(`${v}.${Number(exp) + 1000}.${sig}`, "clave-de-prueba-larga", now)).toBe(false);
    expect(await verifySessionToken("basura", "clave-de-prueba-larga")).toBe(false);
  });

  it("compara contraseñas", async () => {
    expect(await sameSecret("abc", "abc")).toBe(true);
    expect(await sameSecret("abc", "abd")).toBe(false);
  });
});

describe("lectura de la respuesta de la IA", () => {
  it("lee el formato de chat que devuelve gpt-oss", () => {
    const result = { choices: [{ message: { content: '{"mensaje":"hola","avanzar":true}' } }] };
    expect(extractJSON(result)).toEqual({ mensaje: "hola", avanzar: true });
  });

  it("tolera bloques ```json y texto alrededor", () => {
    expect(extractJSON({ response: '```json\n{"a":1}\n```' })).toEqual({ a: 1 });
    expect(extractJSON({ response: 'Aquí va: {"a":2} listo' })).toEqual({ a: 2 });
  });

  it("devuelve undefined si no hay JSON", () => {
    expect(extractJSON({ choices: [{ message: { content: null } }] })).toBeUndefined();
    expect(extractJSON({ response: "sin json" })).toBeUndefined();
  });
});

describe("validación", () => {
  const concept = (n: number, prerequisites: number[] = []) => ({ title: `C${n}`, summary: `Resumen ${n}`, prerequisites });

  it("filtra requisitos imposibles en el mapa", () => {
    const map = validateMap({
      overview: "Intro",
      concepts: [concept(1, [1, 2]), concept(2, [1, 5]), concept(3, [2, 1, 1])],
      questions: [{ question: "¿Qué pasaría si...?", concepts: [1, 9] }],
    });
    expect(map?.concepts.map((c) => c.prerequisites)).toEqual([[], [1], [1, 2]]);
    expect(map?.questions[0].concepts).toEqual([1]);
  });

  it("rechaza mapas incompletos", () => {
    expect(validateMap({ overview: "x", concepts: [concept(1)], questions: [] })).toBeNull();
    expect(validateMap("texto")).toBeNull();
  });

  it("descarta conceptos conocidos fuera de rango en el diagnóstico", () => {
    const result = validateDiagnostic({ known: [1, 3, 12], notes: [{ concept: 20, note: "x" }], feedback: "Bien" }, 10);
    expect(result).toEqual({ known: [1, 3], notes: [], feedback: "Bien" });
  });

  it("exige 'avanzar' en las etapas que lo usan", () => {
    expect(validateTutor({ mensaje: "hola" }, "ejercicio", new Set())).toBeNull();
    expect(validateTutor({ mensaje: "hola" }, "abrir", new Set())?.avanzar).toBe(true);
  });

  it("solo acepta cruces con conceptos que existen", () => {
    const base = { mensaje: "m", conexion_valida: true, conexion_con: "x", conexion_descripcion: "d", resumen: "r" };
    expect(validateTutor({ ...base, conexion_concepto_id: 7 }, "cruce", new Set([7]))?.conexionConceptoId).toBe(7);
    expect(validateTutor({ ...base, conexion_concepto_id: 99 }, "cruce", new Set([7]))?.conexionConceptoId).toBeNull();
  });

  it("pide los campos correctos según la etapa", () => {
    expect((tutorSchema("explicar") as { required: string[] }).required).toEqual(["avanzar", "logrado", "huecos", "mensaje"]);
    expect((tutorSchema("abrir") as { required: string[] }).required).toEqual(["mensaje"]);
  });
});

describe("progreso", () => {
  const c = (id: number, position: number, status: string, prerequisites: number[] = [], openSessionId: number | null = null) => ({
    id,
    position,
    status,
    prerequisites,
    openSessionId,
  });

  it("sugiere seguir una sesión abierta antes que nada", () => {
    expect(recommendConcept([c(1, 1, "sin_ver"), c(2, 2, "en_progreso", [], 40)])).toBe(2);
  });

  it("sugiere el primer concepto sin ver con requisitos trabajados", () => {
    const list = [c(1, 1, "conocido"), c(2, 2, "sin_ver", [3]), c(3, 3, "sin_ver", [1])];
    expect(recommendConcept(list)).toBe(3);
  });

  it("solo marca dominado con los cuatro criterios", () => {
    expect(computeStatus({ explained: 1, applied: 1, connected: 1, reviews_passed: 1 })).toBe("en_progreso");
    expect(computeStatus({ explained: 1, applied: 1, connected: 1, reviews_passed: 2 })).toBe("dominado");
  });

  it("limita el tamaño de las notas conservando lo más reciente", () => {
    const notes = appendNote("a".repeat(1500), "nota nueva");
    expect(notes.length).toBe(1500);
    expect(notes.endsWith("nota nueva")).toBe(true);
  });
});

describe("markdown seguro", () => {
  it("escapa HTML que venga de la IA", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)"> **hola** `<b>`');
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("<strong>hola</strong>");
    expect(html).toContain("<code>&lt;b&gt;</code>");
  });

  it("muestra el pseudocódigo como bloque de código", () => {
    const html = renderMarkdown("Mira:\n```\nSI x > 3 ENTONCES\n  <script>\n```\n- uno\n- dos");
    expect(html).toContain("<pre><code>SI x &gt; 3 ENTONCES\n  &lt;script&gt;</code></pre>");
    expect(html).toContain("<ul><li>uno</li><li>dos</li></ul>");
  });
});
