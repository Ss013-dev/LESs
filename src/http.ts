// Utilidades HTTP: respuestas JSON, errores y validación de la entrada.

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "error",
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

const MAX_BODY_CHARS = 30_000;

/** Lee un cuerpo JSON. Exigir application/json impide envíos desde formularios de otros sitios. */
export async function readJSON(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new HttpError(415, "Se esperaba JSON.");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) throw new HttpError(413, "El mensaje es demasiado largo.");
  let value: unknown;
  try {
    value = JSON.parse(text || "{}");
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
  if (!isRecord(value)) throw new HttpError(400, "Se esperaba un objeto JSON.");
  return value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tooLong(label: string, max: number): HttpError {
  const capitalized = label.charAt(0).toUpperCase() + label.slice(1);
  return new HttpError(400, `${capitalized} es demasiado largo (máximo ${max} caracteres).`);
}

export function requireString(
  body: Record<string, unknown>,
  key: string,
  label: string,
  max: number,
): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, `Falta ${label}.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) throw tooLong(label, max);
  return trimmed;
}

export function optionalString(body: Record<string, unknown>, key: string, label: string, max: number): string {
  const value = body[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new HttpError(400, `${label} debe ser texto.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw tooLong(label, max);
  return trimmed;
}

export function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, "Identificador inválido.");
  return id;
}
