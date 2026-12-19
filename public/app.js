// Interfaz de LESs: temas, mapa de conceptos, diagnóstico y sesiones con el tutor.
// Navegación por "hash": #/ (temas), #/tema/ID (mapa) y #/sesion/ID (tutor).

import { renderMarkdown } from "./markdown.js";

const app = document.getElementById("app");
const usageEl = document.getElementById("usage");
const logoutBtn = document.getElementById("logout");

const STATUS_LABEL = {
  sin_ver: "Sin ver",
  conocido: "Ya lo sabías",
  en_progreso: "En progreso",
  dominado: "Dominado",
};

const STAGES = [
  ["reto", "Reto"],
  ["ejercicio", "Ejercicio"],
  ["explicar", "Explícalo"],
  ["cruce", "Cruce"],
  ["cerrada", "Listo"],
];

const PLACEHOLDER = {
  reto: "¿Cómo crees que funciona? ¿A qué se parece de lo que ya sabes?",
  ejercicio: "Tu respuesta al ejercicio…",
  explicar: "Explícalo con tus palabras, como si se lo contaras a un amigo…",
  cruce: "¿Con qué lo conectas y por qué?",
};

// ---------- Utilidades ----------

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function api(path, { method = "GET", body } = {}) {
  const init = { method, headers: {}, credentials: "same-origin" };
  if (method !== "GET") {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body ?? {});
  }
  let response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "No hay conexión con el servidor. Revisa tu internet.", "red");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new ApiError(response.status, data.error || "Algo falló. Intenta de nuevo.", data.code);
    if (response.status === 401 && path !== "/api/login") showLogin();
    throw error;
  }
  return data;
}

/** Crea elementos del DOM. Los textos van como texto, nunca como HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "markdown") el.innerHTML = renderMarkdown(value);
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

function setView(...nodes) {
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

function loading(text = "Cargando…") {
  return h("p", { class: "loading" }, text);
}

function errorText(error) {
  return h("p", { class: "error", role: "alert" }, error.message);
}

function showError(error) {
  if (error?.code === "sin_sesion") return;
  setView(
    h("section", { class: "card" }, errorText(error), h("button", { onclick: () => route() }, "Reintentar")),
  );
}

function setUsage(usage) {
  if (!usage) return;
  const fmt = (n) => Number(n).toLocaleString("es");
  usageEl.textContent = `IA hoy: ${fmt(usage.neurons)} / ${fmt(usage.limit)}`;
  usageEl.title = "Neuronas de IA usadas hoy. El cupo gratuito se reinicia a medianoche UTC.";
  usageEl.classList.toggle("warn", usage.neurons > usage.limit * 0.8);
  usageEl.hidden = false;
}

async function refreshUsage() {
  try {
    const me = await api("/api/me");
    setUsage(me.usage);
  } catch {
    // No es grave si falla.
  }
}

/** Desactiva un botón mientras corre una tarea y muestra un texto de espera. */
async function busy(button, waitingText, task) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = waitingText;
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

// ---------- Inicio de sesión ----------

function showLogin(message) {
  logoutBtn.hidden = true;
  usageEl.hidden = true;
  const input = h("input", { type: "password", id: "password", autocomplete: "current-password", required: true });
  const error = h("p", { class: "error", role: "alert", hidden: !message }, message ?? "");
  const button = h("button", { type: "submit", class: "primary" }, "Entrar");
  const form = h(
    "form",
    {
      class: "card narrow",
      onsubmit: async (event) => {
        event.preventDefault();
        error.hidden = true;
        try {
          await busy(button, "Entrando…", () => api("/api/login", { method: "POST", body: { password: input.value } }));
          start();
        } catch (e) {
          error.textContent = e.message;
          error.hidden = false;
        }
      },
    },
    h("h1", {}, "Entrar"),
    h("label", { for: "password" }, "Contraseña"),
    input,
    button,
    error,
  );
  setView(form);
  input.focus();
}

logoutBtn.addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" }).catch(() => {});
  showLogin();
});

// ---------- Temas ----------

function progressBar(t) {
  const total = Math.max(t.total, 1);
  const part = (n, cls) => {
    // Se asigna por JavaScript porque la política de seguridad bloquea estilos en línea.
    const span = h("span", { class: cls });
    span.style.width = `${(n / total) * 100}%`;
    return span;
  };
  return h("div", { class: "bar", "aria-hidden": "true" }, part(t.mastered, "mastered"), part(t.in_progress, "progress"), part(t.known, "known"));
}

async function showHome() {
  setView(loading());
  const { topics } = await api("/api/topics");

  const list = topics.length
    ? topics.map((t) =>
        h(
          "a",
          { class: "card topic", href: `#/tema/${t.id}` },
          h("h2", {}, t.title),
          h(
            "p",
            { class: "muted" },
            t.status === "diagnostico"
              ? "Falta el diagnóstico"
              : `${t.in_progress + t.mastered} trabajados · ${t.known} ya los sabías · ${t.total} conceptos`,
          ),
          progressBar(t),
        ),
      )
    : [h("p", { class: "muted" }, "Todavía no tienes temas. Crea el primero abajo.")];

  const title = h("input", { id: "title", maxlength: 120, required: true, placeholder: "Ej.: Inteligencia artificial" });
  const goal = h("textarea", {
    id: "goal",
    rows: 3,
    maxlength: 1000,
    placeholder: "¿Qué quieres lograr? ¿Qué sabes ya? Ej.: hice cursos cortos y quiero entender cómo funciona por dentro.",
  });
  const button = h("button", { type: "submit", class: "primary" }, "Armar el mapa");
  const status = h("p", { class: "muted", hidden: true });
  const form = h(
    "form",
    {
      class: "card",
      onsubmit: async (event) => {
        event.preventDefault();
        status.hidden = false;
        status.className = "muted";
        status.textContent = "La IA está armando el mapa del tema. Puede tardar hasta un minuto.";
        try {
          const topic = await busy(button, "Armando…", () =>
            api("/api/topics", { method: "POST", body: { title: title.value, goal: goal.value } }),
          );
          refreshUsage();
          location.hash = `#/tema/${topic.id}`;
        } catch (e) {
          status.className = "error";
          status.textContent = e.message;
        }
      },
    },
    h("h2", {}, "Nuevo tema"),
    h("label", { for: "title" }, "¿Qué quieres aprender?"),
    title,
    h("label", { for: "goal" }, "Tu objetivo o lo que ya sabes (opcional)"),
    goal,
    button,
    status,
  );

  setView(h("h1", {}, "Tus temas"), ...list, form);
}

async function showTopic(id) {
  setView(loading());
  renderTopic(await api(`/api/topics/${id}`));
}

function renderTopic(topic) {
  const nodes = [
    h("a", { href: "#/", class: "back" }, "← Tus temas"),
    h("h1", {}, topic.title),
    h("section", { class: "card overview", markdown: topic.overview }),
  ];
  if (topic.status === "diagnostico") nodes.push(diagnosticForm(topic));
  else {
    if (topic.feedback) nodes.push(h("section", { class: "card feedback" }, h("h2", {}, "Lo que vio el diagnóstico"), h("div", { markdown: topic.feedback })));
    nodes.push(h("h2", {}, "Mapa del tema"), ...topic.concepts.map((c) => conceptCard(topic, c)));
  }
  nodes.push(deleteTopicButton(topic));
  setView(...nodes);
}

function diagnosticForm(topic) {
  const fields = topic.questions.map((question, i) =>
    h(
      "div",
      { class: "question" },
      h("label", { for: `q${i}` }, `${i + 1}. ${question}`),
      h("textarea", { id: `q${i}`, rows: 3, maxlength: 2000 }),
    ),
  );
  const status = h("p", { class: "muted", hidden: true });
  const send = h("button", { type: "submit", class: "primary" }, "Enviar respuestas");
  const skip = h("button", { type: "button" }, "Saltar diagnóstico");

  skip.addEventListener("click", async () => {
    try {
      renderTopic(await busy(skip, "Saltando…", () => api(`/api/topics/${topic.id}/skip-diagnostic`, { method: "POST" })));
    } catch (e) {
      status.hidden = false;
      status.className = "error";
      status.textContent = e.message;
    }
  });

  return h(
    "form",
    {
      class: "card",
      onsubmit: async (event) => {
        event.preventDefault();
        const answers = topic.questions.map((_, i) => document.getElementById(`q${i}`).value.trim() || "no sé");
        status.hidden = false;
        status.className = "muted";
        status.textContent = "Revisando tus respuestas…";
        try {
          const updated = await busy(send, "Revisando…", () =>
            api(`/api/topics/${topic.id}/diagnostic`, { method: "POST", body: { answers } }),
          );
          refreshUsage();
          renderTopic(updated);
        } catch (e) {
          status.className = "error";
          status.textContent = e.message;
        }
      },
    },
    h("h2", {}, "Diagnóstico"),
    h(
      "p",
      { class: "muted" },
      "Responde en 2 o 3 frases. Si no sabes algo, escribe «no sé» o déjalo vacío: así el mapa empieza donde lo necesitas y no repites lo que ya sabes.",
    ),
    ...fields,
    h("div", { class: "actions" }, send, skip),
    status,
  );
}

function criteria(c) {
  const item = (ok, label) => h("span", { class: ok ? "ok" : "" }, `${ok ? "✓" : "○"} ${label}`);
  return h(
    "div",
    { class: "criteria" },
    item(c.explained, "Explicar"),
    item(c.applied, "Aplicar"),
    item(c.connected, "Conectar"),
    item(c.reviewsPassed >= 2, `Repasos ${Math.min(c.reviewsPassed, 2)}/2`),
  );
}

function conceptCard(topic, c) {
  const byPosition = new Map(topic.concepts.map((x) => [x.position, x]));
  const prerequisites = c.prerequisites.map((p) => byPosition.get(p)).filter(Boolean);
  const recommended = c.id === topic.recommendedId;
  const label = c.openSessionId
    ? "Continuar"
    : c.sessionsDone > 0
      ? "Repasar de nuevo"
      : c.status === "conocido"
        ? "Verlo igual"
        : "Empezar";
  const button = h("button", { class: recommended ? "primary" : "" }, label);
  const error = h("p", { class: "error", hidden: true });

  button.addEventListener("click", async () => {
    if (c.openSessionId) {
      location.hash = `#/sesion/${c.openSessionId}`;
      return;
    }
    try {
      const session = await busy(button, "Preparando el reto…", () => api(`/api/concepts/${c.id}/sessions`, { method: "POST" }));
      refreshUsage();
      location.hash = `#/sesion/${session.id}`;
    } catch (e) {
      error.hidden = false;
      error.textContent = e.message;
    }
  });

  return h(
    "article",
    { class: `card concept status-${c.status}${recommended ? " recommended" : ""}` },
    h(
      "div",
      { class: "concept-head" },
      h("span", { class: "num" }, c.position),
      h("h3", {}, c.title),
      h("span", { class: `chip ${c.status}` }, STATUS_LABEL[c.status] ?? c.status),
    ),
    recommended ? h("p", { class: "next" }, "Siguiente paso sugerido") : null,
    h("p", {}, c.summary),
    prerequisites.length
      ? h("p", { class: "muted small" }, `Antes conviene: ${prerequisites.map((p) => `${p.position}. ${p.title}`).join(", ")}`)
      : null,
    criteria(c),
    button,
    error,
  );
}

function deleteTopicButton(topic) {
  const button = h("button", { class: "danger" }, "Borrar este tema");
  button.addEventListener("click", async () => {
    if (!confirm(`¿Borrar «${topic.title}» y todo su progreso? No se puede deshacer.`)) return;
    try {
      await busy(button, "Borrando…", () => api(`/api/topics/${topic.id}`, { method: "DELETE" }));
      location.hash = "#/";
    } catch (e) {
      alert(e.message);
    }
  });
  return h("div", { class: "footer-actions" }, button);
}

// ---------- Sesión con el tutor ----------

async function showSession(id) {
  setView(loading());
  renderSession(await api(`/api/sessions/${id}`));
}

function stepper(stage) {
  const current = STAGES.findIndex(([key]) => key === stage);
  return h(
    "ol",
    { class: "stepper" },
    STAGES.map(([key, label], i) =>
      h("li", { class: i < current ? "done" : i === current ? "current" : "" }, label),
    ),
  );
}

function messageBubble(message) {
  return message.role === "assistant"
    ? h("div", { class: "msg tutor", markdown: message.content })
    : h("div", { class: "msg me" }, message.content);
}

function renderSession(session, { scroll = false } = {}) {
  const thread = h("div", { class: "thread" }, session.messages.map(messageBubble));
  const nodes = [
    h("a", { href: `#/tema/${session.topic.id}`, class: "back" }, `← ${session.topic.title}`),
    h("h1", {}, `${session.concept.position}. ${session.concept.title}`),
    h("p", { class: "muted" }, session.concept.summary),
    stepper(session.stage),
    thread,
  ];

  if (session.stage === "cerrada") nodes.push(sessionEnd(session));
  else nodes.push(composer(session, thread));

  setView(...nodes);
  if (scroll) {
    // Lleva al inicio de la última respuesta del tutor para leerla desde arriba.
    const replies = thread.querySelectorAll(".msg.tutor");
    replies[replies.length - 1]?.scrollIntoView({ block: "start" });
  }
}

function composer(session, thread) {
  const input = h("textarea", { rows: 4, maxlength: 4000, placeholder: PLACEHOLDER[session.stage] ?? "" });
  const button = h("button", { type: "submit", class: "primary" }, "Enviar");
  const error = h("p", { class: "error", role: "alert", hidden: true });

  const form = h(
    "form",
    {
      class: "composer",
      onsubmit: async (event) => {
        event.preventDefault();
        const content = input.value.trim();
        if (!content || button.disabled) return;
        error.hidden = true;
        const mine = messageBubble({ role: "user", content });
        const thinking = h("div", { class: "msg tutor thinking" }, "Pensando…");
        thread.append(mine, thinking);
        thinking.scrollIntoView({ block: "end" });
        input.disabled = true;
        try {
          const updated = await busy(button, "Enviando…", () =>
            api(`/api/sessions/${session.id}/messages`, { method: "POST", body: { content } }),
          );
          refreshUsage();
          renderSession(updated, { scroll: true });
        } catch (e) {
          mine.remove();
          thinking.remove();
          input.disabled = false;
          error.hidden = false;
          error.textContent = e.message;
        }
      },
    },
    input,
    h("div", { class: "actions" }, button, h("span", { class: "muted small" }, "Ctrl + Enter para enviar")),
    error,
  );

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) form.requestSubmit();
  });
  setTimeout(() => input.focus({ preventScroll: true }), 0);
  return form;
}

function sessionEnd(session) {
  const nodes = [
    h("h2", {}, "Sesión terminada"),
    h("p", { class: "muted" }, "Así va este concepto. Los repasos llegan en la siguiente fase de la herramienta."),
    criteria(session.concept),
    h("div", { class: "actions" }, h("a", { class: "button", href: `#/tema/${session.topic.id}` }, "Volver al mapa")),
  ];
  if (session.next) {
    const next = h("button", { class: "primary" }, `Siguiente: ${session.next.title}`);
    const error = h("p", { class: "error", hidden: true });
    next.addEventListener("click", async () => {
      try {
        const created = await busy(next, "Preparando el reto…", () => api(`/api/concepts/${session.next.id}/sessions`, { method: "POST" }));
        refreshUsage();
        location.hash = `#/sesion/${created.id}`;
      } catch (e) {
        error.hidden = false;
        error.textContent = e.message;
      }
    });
    nodes[3].append(next);
    nodes.push(error);
  }
  return h("section", { class: "card end" }, nodes);
}

// ---------- Arranque y navegación ----------

async function route() {
  const hash = location.hash || "#/";
  try {
    let match;
    if ((match = hash.match(/^#\/tema\/(\d+)$/))) return await showTopic(Number(match[1]));
    if ((match = hash.match(/^#\/sesion\/(\d+)$/))) return await showSession(Number(match[1]));
    return await showHome();
  } catch (error) {
    showError(error);
  }
}

async function start() {
  try {
    const me = await api("/api/me");
    setUsage(me.usage);
    logoutBtn.hidden = false;
    await route();
  } catch (error) {
    if (error.code === "sin_sesion") return;
    setView(h("section", { class: "card narrow" }, h("h1", {}, "LESs"), errorText(error)));
  }
}

window.addEventListener("hashchange", route);
start();
