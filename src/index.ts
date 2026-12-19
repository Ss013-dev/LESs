// Punto de entrada del Worker. La página web la sirve Cloudflare desde /public;
// aquí solo llegan las rutas /api/*.

import { usageToday } from "./ai";
import { handleLogin, handleLogout, requireAuth } from "./auth";
import { HttpError, json, optionalString, parseId, readJSON, requireString } from "./http";
import { createTopic, deleteTopic, getTopic, listTopics, skipDiagnostic, submitDiagnostic } from "./topics";
import { getSession, sendMessage, startSession } from "./tutor";

type Handler = (request: Request, env: Env, params: string[]) => Promise<unknown>;

const routes: [string, RegExp, Handler][] = [
  ["GET", /^\/api\/me$/, async (_r, env) => ({ ok: true, usage: await usageToday(env) })],

  ["GET", /^\/api\/topics$/, async (_r, env) => ({ topics: await listTopics(env) })],
  [
    "POST",
    /^\/api\/topics$/,
    async (request, env) => {
      const body = await readJSON(request);
      const title = requireString(body, "title", "el tema", 120);
      const goal = optionalString(body, "goal", "El objetivo", 1000);
      return createTopic(env, title, goal);
    },
  ],
  ["GET", /^\/api\/topics\/(\d+)$/, async (_r, env, [id]) => getTopic(env, parseId(id))],
  ["DELETE", /^\/api\/topics\/(\d+)$/, async (_r, env, [id]) => deleteTopic(env, parseId(id))],
  [
    "POST",
    /^\/api\/topics\/(\d+)\/diagnostic$/,
    async (request, env, [id]) => {
      const body = await readJSON(request);
      const answers = body.answers;
      if (!Array.isArray(answers) || answers.length > 10 || answers.some((a) => typeof a !== "string" || a.length > 2000)) {
        throw new HttpError(400, "Respuestas inválidas (máximo 2000 caracteres cada una).");
      }
      return submitDiagnostic(env, parseId(id), answers.map((a: string) => a.trim()));
    },
  ],
  ["POST", /^\/api\/topics\/(\d+)\/skip-diagnostic$/, async (_r, env, [id]) => skipDiagnostic(env, parseId(id))],

  ["POST", /^\/api\/concepts\/(\d+)\/sessions$/, async (_r, env, [id]) => startSession(env, parseId(id))],
  ["GET", /^\/api\/sessions\/(\d+)$/, async (_r, env, [id]) => getSession(env, parseId(id))],
  [
    "POST",
    /^\/api\/sessions\/(\d+)\/messages$/,
    async (request, env, [id]) => {
      const body = await readJSON(request);
      const content = requireString(body, "content", "tu mensaje", 4000);
      return sendMessage(env, parseId(id), content);
    },
  ],
];

async function handleApi(request: Request, env: Env, path: string): Promise<Response> {
  // Las peticiones que cambian datos deben ser JSON: un formulario de otro sitio no puede enviarlas.
  if (request.method !== "GET" && !(request.headers.get("content-type") ?? "").includes("application/json")) {
    throw new HttpError(415, "Se esperaba JSON.");
  }
  if (path === "/api/login" && request.method === "POST") return handleLogin(request, env);
  if (path === "/api/logout" && request.method === "POST") return handleLogout();

  await requireAuth(request, env);
  for (const [method, pattern, handler] of routes) {
    const match = path.match(pattern);
    if (match && request.method === method) return json(await handler(request, env, match.slice(1)));
  }
  throw new HttpError(404, "Ruta no encontrada.");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/api/")) return new Response("No encontrado", { status: 404 });
    try {
      return await handleApi(request, env, path);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message, code: error.code }, error.status);
      console.error("Error inesperado:", error);
      return json({ error: "Algo falló en el servidor. Intenta de nuevo.", code: "error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
