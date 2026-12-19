// Acceso con una sola contraseña (la app es para una persona).
// La contraseña vive como secreto de Cloudflare (APP_PASSWORD) y nunca en el código.
// Al entrar se entrega una cookie firmada con HMAC que dura 30 días.

import { HttpError, json, readJSON } from "./http";

const COOKIE_NAME = "less_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 12;
const MAX_FAILED_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const encoder = new TextEncoder();

export function configuredPassword(env: Env): string {
  const password = env.APP_PASSWORD;
  if (!password) {
    throw new HttpError(503, "Falta configurar la contraseña. Ejecuta: npm run password", "sin_password");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(
      503,
      `La contraseña configurada es muy corta. Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      "password_corta",
    );
  }
  return password;
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of array) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error("base64url inválido");
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(`less-session:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(secret: string, now = Date.now()): Promise<string> {
  const payload = `v1.${now + SESSION_MS}`;
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(signature)}`;
}

export async function verifySessionToken(token: string, secret: string, now = Date.now()): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expires = Number(parts[1]);
  if (!Number.isSafeInteger(expires) || expires <= now) return false;
  let signature: Uint8Array;
  try {
    signature = fromBase64Url(parts[2]);
  } catch {
    return false;
  }
  // crypto.subtle.verify compara en tiempo constante.
  return crypto.subtle.verify("HMAC", await signingKey(secret), signature, encoder.encode(`v1.${parts[1]}`));
}

/** Compara dos textos sin filtrar por tiempo cuántos caracteres coinciden. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const x = new Uint8Array(hashA);
  const y = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

function sessionCookie(value: string, maxAgeSeconds: number): string {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

export async function requireAuth(request: Request, env: Env): Promise<void> {
  const secret = configuredPassword(env);
  const token = readCookie(request, COOKIE_NAME);
  if (!token || !(await verifySessionToken(token, secret))) {
    throw new HttpError(401, "Inicia sesión para continuar.", "sin_sesion");
  }
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  const secret = configuredPassword(env);
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const now = Date.now();

  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND created_at > ?")
    .bind(ip, now - ATTEMPT_WINDOW_MS)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_FAILED_ATTEMPTS) {
    throw new HttpError(429, "Demasiados intentos fallidos. Espera 15 minutos.", "bloqueado");
  }

  const body = await readJSON(request);
  const password = typeof body.password === "string" ? body.password : "";
  if (!(await sameSecret(password, secret))) {
    await env.DB.prepare("INSERT INTO login_attempts (ip, created_at) VALUES (?, ?)").bind(ip, now).run();
    throw new HttpError(401, "Contraseña incorrecta.", "password_incorrecta");
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ? OR created_at < ?")
    .bind(ip, now - ATTEMPT_WINDOW_MS)
    .run();
  const token = await createSessionToken(secret, now);
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, SESSION_MS / 1000) });
}

export function handleLogout(): Response {
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
}
