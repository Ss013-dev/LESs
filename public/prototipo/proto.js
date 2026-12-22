// Prototipo de LESs: camino de lecciones, diagnóstico y una lección interactiva.
// Todo corre en el navegador; el avance se guarda en localStorage.

import { DIAGNOSTIC, LESSON, SOURCES, TOPIC } from "./contenido.js";

const root = document.getElementById("root");

// ---------- Estado guardado ----------

const KEY = "less-prototipo";
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
};
const save = (patch) => {
  const next = { ...load(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
};

// ---------- DOM ----------

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Escapa el texto y solo permite **negritas**. */
function fmt(text) {
  return esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "html") el.innerHTML = value; // solo con texto pasado por fmt()
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}
const SVG_NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  for (const child of children) el.append(child);
  return el;
}

const ICONS = {
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  lock: '<rect x="5.5" y="11" width="13" height="9" rx="2.5"/><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"/>',
  spark: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.4-1.5 1.1-2A6 6 0 0 0 12 3z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  book: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18v13H6.5A1.5 1.5 0 0 0 5 18.5z"/><path d="M5 18.5A1.5 1.5 0 0 0 6.5 20H18"/><path d="M9 8h5"/>',
};

function icon(name, size = 24) {
  const svg = s("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": name === "check" ? 2.8 : 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  });
  svg.innerHTML = ICONS[name];
  return svg;
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
// ---------- Sonido (suave, se puede silenciar) ----------

let audio = null;
const NOTES = { good: [660, 880], bad: [233, 196], done: [523, 659, 784, 1047], tap: [540] };

function play(kind) {
  if (load().sound === false) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const t0 = audio.currentTime + 0.01;
    NOTES[kind].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = kind === "bad" ? "triangle" : "sine";
      osc.frequency.value = freq;
      const start = t0 + i * 0.085;
      const peak = kind === "tap" ? 0.025 : 0.06;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (kind === "tap" ? 0.08 : 0.24));
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // Sin sonido no pasa nada.
  }
}

// ---------- Avisos cortos ----------

const toastEl = h("div", { class: "toast", role: "status", "aria-live": "polite" });
document.body.append(toastEl);
let toastTimer = 0;

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.remove("show");
  void toastEl.offsetWidth; // reinicia la animación
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

// ---------- Navegación ----------

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  window.scrollTo(0, 0);
  if (location.hash === "#/diagnostico") return showDiagnostic();
  if (location.hash === "#/leccion") return startLesson();
  if (!load().diagDone) return showWelcome();
  return showPath();
}
// ---------- Bienvenida ----------

/** Dibujo de puntos agrupados: la idea de un mapa de significados. */
function constellation() {
  const groups = [
    { cls: "c-animal", pts: [[30, 34], [46, 24], [40, 50]] },
    { cls: "c-food", pts: [[128, 112], [146, 96], [150, 124]] },
    { cls: "c-accent", pts: [[96, 64]] },
  ];
  const svg = s("svg", { viewBox: "0 0 180 150", class: "art", "aria-hidden": "true" });
  const links = [[[30, 34], [46, 24]], [[46, 24], [40, 50]], [[40, 50], [30, 34]], [[128, 112], [146, 96]], [[146, 96], [150, 124]], [[40, 50], [96, 64]], [[96, 64], [128, 112]]];
  for (const [[x1, y1], [x2, y2]] of links) svg.append(s("line", { x1, y1, x2, y2, class: "art-link" }));
  groups.forEach((g, gi) =>
    g.pts.forEach(([cx, cy], i) => svg.append(s("circle", { cx, cy, r: g.cls === "c-accent" ? 9 : 6, class: `art-dot ${g.cls} float-${(gi + i) % 3}` }))),
  );
  return svg;
}

function showWelcome() {
  root.replaceChildren(
    h(
      "div",
      { class: "screen welcome" },
      h("div", { class: "welcome-art" }, constellation()),
      h("p", { class: "eyebrow" }, "Nuevo tema"),
      h("h1", {}, TOPIC.title),
      h("p", { class: "lead" }, TOPIC.pitch),
      h("p", { class: "meta" }, `${TOPIC.lessons.length} lecciones · 10 a 15 min cada una`),
      h(
        "div",
        { class: "welcome-actions" },
        h("button", { class: "primary", type: "button", onclick: () => go("#/diagnostico") }, "Empezar con 4 preguntas rápidas"),
        h(
          "button",
          { class: "ghost", type: "button", onclick: () => (save({ diagDone: true, known: [] }), go("#/")) },
          "Saltar y ver el camino",
        ),
      ),
      h("p", { class: "proto-note" }, "Prototipo: el contenido está escrito a mano para que veas cómo se sentiría."),
    ),
  );
}
// ---------- Camino de lecciones ----------

const NODE_GAP = 100;
const NODE_TOP = 44;

function trailPath(xs, upTo) {
  let d = `M ${xs[0]} ${NODE_TOP}`;
  for (let i = 1; i <= upTo; i++) {
    const y0 = NODE_TOP + NODE_GAP * (i - 1);
    const y1 = NODE_TOP + NODE_GAP * i;
    const mid = (y0 + y1) / 2;
    d += ` C ${xs[i - 1]} ${mid}, ${xs[i]} ${mid}, ${xs[i]} ${y1}`;
  }
  return d;
}

function showPath() {
  const state = load();
  const known = new Set(state.known ?? []);
  const doneCount = state.lessonDone ? 1 : 0;
  const currentId = doneCount + 1;
  const nodes = TOPIC.lessons.map((lesson) => ({
    ...lesson,
    state: lesson.id <= doneCount ? "done" : lesson.id === currentId ? "current" : known.has(lesson.id) ? "known" : "locked",
  }));
  const xs = nodes.map((_, i) => Math.round(58 + Math.sin(i * 1.1) * 26));
  const height = NODE_TOP * 2 + NODE_GAP * (nodes.length - 1);

  const trail = s("svg", { class: "trail", width: 120, height, viewBox: `0 0 120 ${height}`, "aria-hidden": "true" });
  trail.append(s("path", { d: trailPath(xs, nodes.length - 1), class: "trail-bg" }));
  if (doneCount > 0) trail.append(s("path", { d: trailPath(xs, doneCount), class: "trail-done" }));

  const open = (node) => {
    if (node.id === 1) return go("#/leccion");
    toast("En el prototipo solo está la lección 1.");
  };

  const path = h("div", { class: "path" }, trail);
  path.style.height = `${height}px`;
  nodes.forEach((node, i) => {
    const y = NODE_TOP + NODE_GAP * i;
    const content = node.state === "done" ? icon("check", 28) : node.state === "locked" ? icon("lock", 22) : String(node.id);
    const button = h("button", { class: `node ${node.state}`, type: "button", "aria-label": `Lección ${node.id}: ${node.title}`, onclick: () => open(node) }, content);
    button.style.left = `${xs[i]}px`;
    button.style.top = `${y}px`;
    const sub = node.state === "done" ? "Completada · repaso mañana" : node.state === "known" ? "Ya tienes la base" : node.subtitle;
    const label = h(
      "div",
      { class: `node-label ${node.state}`, onclick: () => open(node) },
      h("strong", {}, node.title),
      h("span", {}, sub),
      node.state === "current" && node.minutes ? h("span", { class: "start-pill" }, `Empezar · ${node.minutes} min`) : null,
    );
    label.style.top = `${y}px`;
    path.append(button, label);
  });
  const bar = h("span", { class: "thin-fill" });
  bar.style.width = `${(doneCount / nodes.length) * 100}%`;

  root.replaceChildren(
    h(
      "div",
      { class: "screen path-screen" },
      h("header", { class: "brandbar" }, h("span", { class: "brand" }, "LESs"), h("span", { class: "proto-badge" }, "Prototipo")),
      h("p", { class: "eyebrow" }, "Tu camino"),
      h("h1", {}, TOPIC.title),
      h("div", { class: "thin-bar" }, bar),
      h("p", { class: "meta" }, `${doneCount} de ${nodes.length} lecciones · ${known.size} con base previa`),
      doneCount > 0
        ? h("div", { class: "review-card" }, h("strong", {}, "Mañana: 1 repaso"), h("span", {}, "3 preguntas cortas de «Palabras con coordenadas» para que no se te olvide."))
        : null,
      path,
      h(
        "button",
        {
          class: "ghost small",
          type: "button",
          onclick: () => {
            localStorage.removeItem(KEY);
            go("#/");
          },
        },
        "Reiniciar prototipo",
      ),
    ),
  );
}

// ---------- Estructura de una pantalla de práctica ----------

function shell(onClose) {
  const fill = h("div", { class: "progress-fill" });
  const bar = h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100 }, fill);
  const sound = h("button", { class: "icon-btn", type: "button" });
  const paintSound = () => {
    const on = load().sound !== false;
    sound.replaceChildren(icon(on ? "sound" : "mute", 22));
    sound.setAttribute("aria-label", on ? "Silenciar" : "Activar sonido");
  };
  sound.addEventListener("click", () => (save({ sound: load().sound === false }), paintSound()));
  paintSound();
  const close = h("button", { class: "icon-btn", type: "button", "aria-label": "Salir", onclick: onClose }, icon("close", 22));
  const stage = h("main", { class: "stage" });
  const dock = h("footer", { class: "dock" });
  const screen = h("div", { class: "screen practice" }, h("header", { class: "practice-top" }, close, bar, sound), stage, dock);
  root.replaceChildren(screen);
  return {
    stage,
    dock,
    bar,
    setProgress(p) {
      fill.style.width = `${Math.round(p * 100)}%`;
      bar.setAttribute("aria-valuenow", Math.round(p * 100));
    },
    show(...nodes) {
      stage.replaceChildren(h("div", { class: "step enter" }, ...nodes));
      stage.scrollTop = 0;
    },
  };
}
function dockAction(dock, label, onClick, enabled = true) {
  const button = h("button", { class: "primary", type: "button", disabled: !enabled, onclick: onClick }, label);
  dock.className = "dock";
  dock.replaceChildren(h("div", { class: "dock-inner" }, button));
  return button;
}

// "tip" es para pedir un ajuste en ejercicios de construir: no es un error, es una pista.
const TONE_ICON = { good: "check", bad: "x", neutral: "spark", tip: "bulb" };

function dockFeedback(dock, fb, onButton) {
  dock.className = `dock sheet ${fb.tone}`;
  const button = h("button", { class: `primary ${fb.tone}`, type: "button", onclick: onButton }, fb.button ?? "Continuar");
  dock.replaceChildren(
    h(
      "div",
      { class: "dock-inner", role: "status" },
      h("div", { class: "fb-head" }, h("span", { class: "fb-icon" }, icon(TONE_ICON[fb.tone], 18)), h("strong", {}, fb.title)),
      fb.text ? h("p", { class: "fb-text", html: fmt(fb.text) }) : null,
      fb.note ? h("p", { class: "fb-note" }, fb.note) : null,
      fb.deeper ? deeperBox(fb.deeper) : null,
      sourcesBox(fb.sources),
      button,
    ),
  );
  button.focus({ preventScroll: true });
}

function deeperBox(text) {
  return h("details", { class: "deeper" }, h("summary", {}, icon("bulb", 18), "Más a fondo"), h("p", { html: fmt(text) }));
}

function sourceItem(src) {
  return h(
    "li",
    {},
    h("a", { href: src.url, target: "_blank", rel: "noopener noreferrer" }, src.title),
    h("span", {}, [src.by, src.year].filter(Boolean).join(" · ")),
  );
}

/** Caja desplegable con las fuentes de un paso. */
function sourcesBox(ids) {
  const list = (ids ?? []).map((id) => SOURCES[id]).filter(Boolean);
  if (!list.length) return null;
  return h(
    "details",
    { class: "sources" },
    h("summary", {}, icon("book", 16), list.length === 1 ? "1 fuente" : `${list.length} fuentes`),
    h("ul", {}, list.map(sourceItem)),
  );
}

const eyebrow = (text, tone = "") => (text ? h("p", { class: `eyebrow ${tone}` }, text) : null);
const promptEl = (text) => h("p", { class: "prompt", html: fmt(text) });

// Enter avanza; los números 1 a 9 eligen opciones.
document.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target.matches?.("textarea, input")) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) document.querySelector(".dock button.primary:not(:disabled)")?.click();
    return;
  }
  if (event.key === "Enter") {
    const button = document.querySelector(".dock button.primary:not(:disabled)");
    if (button && document.activeElement !== button) {
      event.preventDefault();
      button.click();
    }
    return;
  }
  if (/^[1-9]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    document.querySelectorAll(".stage [data-key]")[Number(event.key) - 1]?.click();
  }
});
// ---------- Piezas comunes ----------

/** Lista de opciones para tocar. Cada opción es texto (con **negritas**) o un nodo. */
function optionList(items, onChange, { multi = false } = {}) {
  const selected = new Set();
  let locked = false;
  const buttons = items.map((content, i) => {
    const body = typeof content === "string" ? h("span", { class: "opt-text", html: fmt(content) }) : content;
    const button = h("button", { class: "opt", type: "button", "data-key": i + 1, "aria-pressed": "false" }, h("span", { class: "key" }, i + 1), body);
    button.addEventListener("click", () => {
      if (locked) return;
      if (multi && selected.has(i)) selected.delete(i);
      else {
        if (!multi) selected.clear();
        selected.add(i);
      }
      buttons.forEach((b, j) => {
        b.classList.toggle("sel", selected.has(j));
        b.setAttribute("aria-pressed", String(selected.has(j)));
      });
      play("tap");
      onChange([...selected]);
    });
    return button;
  });
  return {
    el: h("div", { class: "opts" }, buttons),
    selected: () => [...selected],
    lock() {
      locked = true;
      buttons.forEach((b) => b.classList.add("locked"));
    },
    mark(i, cls) {
      buttons[i].classList.remove("sel");
      buttons[i].classList.add(cls);
    },
  };
}

function display(d) {
  if (!d) return null;
  if (d.type === "chips") return h("div", { class: "chips" }, d.items.map((t) => h("span", { class: "chip" }, t)));
  if (d.type === "flow") {
    return h(
      "div",
      { class: "flow" },
      d.items.map((t, i) => [i ? h("span", { class: "flow-arrow" }, "→") : null, h("span", { class: `chip big ${t === "?" ? "unknown" : ""}` }, t)]),
    );
  }
  if (d.type === "sentence") return h("p", { class: "sentence", html: fmt(d.text).replace("___", '<span class="blank"></span>') });
  if (d.type === "definition") return h("div", { class: "definition" }, h("strong", {}, d.term), h("span", {}, d.text));
  return null;
}
// ---------- Tipos de paso ----------
// Cada uno devuelve { el, check?, lock?, unlock?, cta?, ready? }.
// Si no hay check, el botón solo dice "Continuar".

const GOOD_TITLES = ["¡Bien!", "¡Eso es!", "Correcto", "¡Exacto!"];

function renderInfo(step) {
  return {
    el: h(
      "div",
      { class: "info" },
      eyebrow(step.eyebrow, "soft"),
      h("p", { class: "lead", html: fmt(step.text) }),
      display(step.display),
      step.after ? h("p", { class: "after", html: fmt(step.after) }) : null,
      step.deeper ? deeperBox(step.deeper) : null,
      sourcesBox(step.sources),
    ),
  };
}

function renderPredict(step, ctx) {
  let chosen = null;
  const opts = optionList(step.options.map((o) => o.text), ([i]) => ((chosen = i), ctx.ready(true)));
  return {
    el: h("div", {}, eyebrow(step.eyebrow, "think"), promptEl(step.prompt), h("p", { class: "hint" }, "No hay respuesta mala: es para que pienses primero."), opts.el),
    cta: "Ver qué pasa",
    check() {
      opts.lock();
      return { tone: "neutral", title: step.options[chosen].reply, text: step.reveal, scored: false };
    },
  };
}

function renderChoice(step, ctx) {
  const opts = optionList(step.options.map((o) => o.text), (sel) => ctx.ready(sel.length > 0), { multi: !!step.multi });
  return {
    el: h(
      "div",
      {},
      eyebrow(step.eyebrow),
      promptEl(step.prompt),
      step.multi ? h("p", { class: "hint" }, "Puede haber más de una.") : null,
      display(step.display),
      opts.el,
    ),
    check() {
      const sel = opts.selected();
      const right = step.options.flatMap((o, i) => (o.correct ? [i] : []));
      const correct = sel.length === right.length && right.every((i) => sel.includes(i));
      opts.lock();
      step.options.forEach((o, i) => {
        if (o.correct) opts.mark(i, sel.includes(i) ? "good" : "reveal");
        else if (sel.includes(i)) opts.mark(i, "bad");
      });
      const why = step.multi ? null : step.options[sel[0]].why;
      return {
        tone: correct ? "good" : "bad",
        title: correct ? pick(GOOD_TITLES) : "No exactamente",
        text: correct ? (why ?? step.good) : (why ?? step.bad),
        deeper: step.deeper,
        scored: true,
        correct,
      };
    },
  };
}
function place(el, x, y) {
  el.style.left = `${x}%`;
  el.style.top = `${y}%`;
}

function renderPlane(step, ctx) {
  const board = h("div", { class: "board" });
  const lines = s("svg", { class: "board-lines", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  const halos = Object.entries(step.groups).map(([group, label]) => ({ group, el: h("div", { class: `halo ${group}` }, h("span", {}, label)) }));
  board.append(...halos.map((x) => x.el), lines);
  const fixed = step.fixed.map((p) => {
    const el = h("div", { class: `pt ${p.group}` }, h("i"), h("span", {}, p.label));
    place(el, p.x, p.y);
    board.append(el);
    return p;
  });
  const status = h("div", { class: "board-status" });
  let locked = false;

  const nearest = (m) => fixed.reduce((best, p) => (Math.hypot(p.x - m.x, p.y - m.y) < Math.hypot(best.x - m.x, best.y - m.y) ? p : best));

  const movers = step.movers.map((m) => {
    const line = s("line", { class: "near-line" });
    lines.append(line);
    const el = h("button", { class: "mover", type: "button", "aria-label": `${m.label}: arrástralo o muévelo con las flechas` }, h("i"), m.label);
    board.append(el);
    return { ...m, el, line, moved: false };
  });

  function update() {
    for (const m of movers) {
      place(m.el, m.x, m.y);
      m.el.classList.toggle("flip", m.x > 62);
      const n = nearest(m);
      for (const [k, v] of Object.entries({ x1: m.x, y1: m.y, x2: n.x, y2: n.y })) m.line.setAttribute(k, v);
      m.line.classList.toggle("on", m.moved);
    }
    status.replaceChildren(
      ...movers.map((m) =>
        h("span", { class: m.moved ? "" : "muted" }, m.moved ? h("strong", {}, m.label) : m.label, m.moved ? ` cerca de ${nearest(m).label}` : ": sin mover"),
      ),
    );
    ctx.ready(movers.every((m) => m.moved));
  }

  function moveTo(m, x, y) {
    m.x = clamp(x, 6, 94);
    m.y = clamp(y, 6, 94);
    m.moved = true;
    update();
  }
  for (const m of movers) {
    m.el.addEventListener("pointerdown", (event) => {
      if (locked) return;
      event.preventDefault();
      m.el.setPointerCapture(event.pointerId);
      m.el.classList.add("dragging");
      // Se conserva la distancia entre el dedo y el punto para que no salte al tocarlo.
      const toPct = (e) => {
        const r = board.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
      };
      const [startX, startY] = toPct(event);
      const offset = [m.x - startX, m.y - startY];
      const move = (e) => {
        const [x, y] = toPct(e);
        moveTo(m, x + offset[0], y + offset[1]);
      };
      const up = () => {
        m.el.classList.remove("dragging");
        m.el.removeEventListener("pointermove", move);
        m.el.removeEventListener("pointerup", up);
        m.el.removeEventListener("pointercancel", up);
      };
      m.el.addEventListener("pointermove", move);
      m.el.addEventListener("pointerup", up);
      m.el.addEventListener("pointercancel", up);
    });
    m.el.addEventListener("keydown", (event) => {
      const delta = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[event.key];
      if (!delta || locked) return;
      event.preventDefault();
      moveTo(m, m.x + delta[0], m.y + delta[1]);
    });
  }
  update();

  return {
    el: h("div", {}, eyebrow(step.eyebrow), promptEl(step.prompt), board, status),
    check() {
      const wrong = movers.filter((m) => nearest(m).group !== m.group);
      const correct = wrong.length === 0;
      movers.forEach((m) => m.el.classList.add(wrong.includes(m) ? "tip" : "good"));
      if (correct) {
        for (const halo of halos) {
          const members = [...fixed, ...movers].filter((p) => p.group === halo.group);
          place(halo.el, members.reduce((a, p) => a + p.x, 0) / members.length, members.reduce((a, p) => a + p.y, 0) / members.length);
        }
        board.classList.add("solved");
      }
      if (correct) return { tone: "good", title: "¡Eso es!", text: step.good, scored: true, correct };
      // Pista concreta sobre lo que se ve en el mapa, sin marcarlo como error.
      const text = wrong.map((m) => `**${m.label}** quedó junto a ${nearest(m).label}. ¿Es lo que más se le parece?`).join(" ");
      return { tone: "tip", title: "Mueve una palabra", text, scored: true, correct, retryInPlace: true };
    },
    lock: () => (locked = true),
    unlock() {
      locked = false;
      movers.forEach((m) => m.el.classList.remove("tip", "good"));
    },
  };
}
function cosine(a, b) {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const norm = (v) => Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  const denominator = norm(a) * norm(b);
  return denominator === 0 ? 0 : dot / denominator;
}

/**
 * Construir un embedding con barras. La tarea es describir al objetivo (el tigre) rasgo por rasgo;
 * el medidor de parecido solo muestra la consecuencia, no es una meta que haya que llevar al máximo.
 * Se revisa cada rasgo por separado y, si alguno no encaja, se señala ese rasgo con una pista.
 */
function renderSliders(step, ctx) {
  const values = step.dims.map(() => 0.5);
  const touched = step.dims.map(() => false);
  const reference = step.dims.map((d) => d.ref);
  let locked = false;
  const value = h("strong", { class: "meter-value" });
  const fill = h("span", { class: "meter-fill" });
  const meter = h(
    "div",
    { class: "meter" },
    h("div", { class: "meter-head" }, h("span", {}, `Parecido con el ${step.reference}`), value),
    h("div", { class: "meter-bar" }, fill),
  );
  const pending = h("p", { class: "hint below" });

  const inputs = [];
  const rows = step.dims.map((d, i) => {
    const refFill = h("span", { class: "ref-fill" });
    refFill.style.width = `${d.ref * 100}%`;
    const input = h("input", { type: "range", min: 0, max: 100, step: 1, value: 50, "aria-label": `${d.label} Para el ${step.target}` });
    input.addEventListener("input", () => {
      if (locked) {
        input.value = String(values[i] * 100);
        return;
      }
      values[i] = Number(input.value) / 100;
      touched[i] = true;
      paint();
    });
    inputs.push(input);
    return h(
      "div",
      { class: "dim" },
      h("div", { class: "dim-label" }, d.label),
      h("div", { class: "dim-row" }, h("span", { class: "dim-name" }, step.reference), h("span", { class: "ref-bar" }, refFill)),
      h("div", { class: "dim-row" }, h("span", { class: "dim-name accent" }, step.target), input),
    );
  });

  function paint() {
    inputs.forEach((input, i) => input.style.setProperty("--val", `${values[i] * 100}%`));
    rows.forEach((row, i) => row.classList.toggle("untouched", !touched[i]));
    const sim = Math.round(cosine(values, reference) * 100);
    value.textContent = `${sim} %`;
    fill.style.width = `${sim}%`;
    const left = touched.filter((t) => !t).length;
    pending.textContent = left ? `Te falta mover ${left === 1 ? "1 barra" : `${left} barras`}.` : "";
    ctx.ready(left === 0);
    return sim;
  }
  paint();

  return {
    el: h(
      "div",
      {},
      eyebrow(step.eyebrow),
      promptEl(step.prompt),
      meter,
      h("p", { class: "scale-legend" }, h("span", {}, "← no"), h("span", {}, "sí →")),
      h("div", { class: "dims" }, rows),
      pending,
    ),
    check() {
      const sim = paint();
      const failing = step.dims.flatMap((d, i) => {
        if (d.min !== undefined && values[i] < d.min) return [{ i, text: d.low }];
        if (d.max !== undefined && values[i] > d.max) return [{ i, text: d.high }];
        return [];
      });
      if (!failing.length) {
        return { tone: "good", title: `¡Bien! Tu ${step.target} se parece un ${sim} % al ${step.reference}`, text: step.good, scored: true, correct: true };
      }
      failing.forEach((f) => rows[f.i].classList.add("focus"));
      rows[failing[0].i].scrollIntoView({ block: "center", behavior: "smooth" });
      return {
        tone: "tip",
        title: failing.length === 1 ? "Ajusta una barra" : `Ajusta ${failing.length} barras`,
        text: failing.map((f) => f.text).join(" "),
        scored: true,
        correct: false,
        retryInPlace: true,
      };
    },
    lock: () => (locked = true),
    unlock() {
      locked = false;
      rows.forEach((row) => row.classList.remove("focus"));
    },
  };
}

function renderAnalogy(step, ctx) {
  const toSvg = (p) => ({ x: 12 + p.x * 0.8, y: 88 - p.y * 0.8 });
  const svg = s("svg", { class: "analogy", viewBox: "0 0 100 100", role: "img", "aria-label": "Mapa con hombre, mujer, rey y reina" });
  svg.append(
    s("line", { x1: 12, y1: 88, x2: 96, y2: 88, class: "axis" }),
    s("line", { x1: 12, y1: 88, x2: 12, y2: 4, class: "axis" }),
    s("text", { x: 96, y: 96, class: "axis-label", "text-anchor": "end" }, `${step.axes.x} →`),
    s("text", { x: 4, y: 50, class: "axis-label", transform: "rotate(-90 4 50)", "text-anchor": "middle" }, `${step.axes.y} →`),
  );
  const trails = s("g");
  svg.append(trails);
  const pointEls = step.points.map((p) => {
    const at = toSvg(p);
    const g = s("g", { class: `apt${p.target ? " target" : ""}` }, s("circle", { cx: at.x, cy: at.y, r: 2.6 }), s("text", { x: at.x, y: at.y - 5, "text-anchor": "middle" }, p.label));
    svg.append(g);
    return g;
  });
  const marker = s("g", { class: "marker" }, s("circle", { r: 5.5, class: "marker-halo" }), s("circle", { r: 3.2, class: "marker-dot" }));
  const start = toSvg(step.steps[0].to);
  marker.style.transform = `translate(${start.x}px, ${start.y}px)`;
  svg.append(marker);
  const equation = h("p", { class: "equation" }, "Toca el primer paso");
  const caption = h("p", { class: "caption" });
  let done = 0;
  const buttons = step.steps.map((st, i) => h("button", { class: "op", type: "button", disabled: i > 0, "data-key": i + 1, onclick: () => advance(i) }, st.button));

  function drawTrail(from, to) {
    const a = toSvg(from);
    const b = toSvg(to);
    const line = s("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "trail-line" });
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    line.style.strokeDasharray = `${length}`;
    line.style.strokeDashoffset = `${length}`;
    trails.append(line);
    requestAnimationFrame(() => requestAnimationFrame(() => (line.style.strokeDashoffset = "0")));
  }

  function advance(i) {
    if (i !== done) return;
    const st = step.steps[i];
    if (i > 0) drawTrail(step.steps[i - 1].to, st.to);
    const to = toSvg(st.to);
    if (st.label) {
      trails.append(s("g", { class: "apt ghost" }, s("circle", { cx: to.x, cy: to.y, r: 1.8 }), s("text", { x: to.x + 4, y: to.y - 3 }, st.label)));
    }
    marker.style.transform = `translate(${to.x}px, ${to.y}px)`;
    marker.classList.add("on");
    caption.innerHTML = fmt(st.caption);
    const last = i === step.steps.length - 1;
    equation.textContent = step.steps.slice(0, i + 1).map((x) => x.button).join(" ") + (last ? ` ≈ ${step.result}` : "");
    buttons[i].disabled = true;
    buttons[i].classList.add("used");
    if (buttons[i + 1]) buttons[i + 1].disabled = false;
    done++;
    if (last) {
      setTimeout(() => pointEls.forEach((g) => g.classList.contains("target") && g.classList.add("hit")), 600);
      equation.classList.add("solved");
      play("good");
      ctx.ready(true);
      deeperSlot.replaceChildren(deeperBox(step.deeper), sourcesBox(step.sources) ?? "");
    } else play("tap");
  }

  const deeperSlot = h("div");
  return {
    el: h("div", {}, eyebrow(step.eyebrow), promptEl(step.prompt), h("div", { class: "analogy-wrap" }, svg), equation, h("div", { class: "ops" }, buttons), caption, deeperSlot),
    ready: false,
  };
}
function renderOrder(step, ctx) {
  const items = step.items.map((text, index) => ({ text, index }));
  let pool = shuffled(items);
  while (pool.every((x, k) => x.index === k)) pool = shuffled(items);
  const picked = [];
  let locked = false;
  const answer = h("ol", { class: "order-answer" });
  const poolEl = h("div", { class: "order-pool" });

  function paint() {
    answer.replaceChildren(
      ...step.items.map((_, slot) => {
        const item = picked[slot];
        const remove = () => {
          if (locked) return;
          picked.splice(slot, 1);
          paint();
        };
        return h(
          "li",
          { class: item ? "filled" : "empty" },
          h("span", { class: "slot-n" }, slot + 1),
          item ? h("button", { type: "button", class: "slot-btn", onclick: remove }, item.text) : h("span", { class: "slot-empty" }, "…"),
        );
      }),
    );
    const left = pool.filter((x) => !picked.includes(x));
    poolEl.replaceChildren(
      ...left.map((x, k) =>
        h(
          "button",
          {
            type: "button",
            class: "pool-chip",
            "data-key": k + 1,
            onclick: () => {
              if (locked) return;
              picked.push(x);
              play("tap");
              paint();
            },
          },
          x.text,
        ),
      ),
    );
    ctx.ready(picked.length === step.items.length);
  }
  paint();

  return {
    el: h("div", {}, eyebrow(step.eyebrow), promptEl(step.prompt), h("p", { class: "hint" }, "Toca los pasos en orden. Toca uno ya puesto para quitarlo."), answer, poolEl),
    check() {
      const correct = picked.every((x, k) => x.index === k);
      answer.querySelectorAll("li").forEach((li, k) => li.classList.add(picked[k].index === k ? "good" : "bad"));
      return { tone: correct ? "good" : "bad", title: correct ? pick(GOOD_TITLES) : "El orden no es ese", text: correct ? step.good : step.bad, scored: true, correct };
    },
    lock: () => (locked = true),
  };
}
function renderFill(step, ctx) {
  let chosen = null;
  let locked = false;
  const blank = h("span", { class: "blank-slot" }, "____");
  const code = h(
    "pre",
    { class: "code" },
    step.code.map((line) => {
      if (!line.includes("____")) return h("span", { class: "line" }, line);
      const [before, after] = line.split("____");
      return h("span", { class: "line" }, before, blank, after);
    }),
  );
  const picks = step.options.map((option, i) =>
    h(
      "button",
      {
        type: "button",
        class: "pick",
        "data-key": i + 1,
        onclick: () => {
          if (locked) return;
          chosen = option;
          blank.textContent = option;
          blank.classList.add("filled");
          picks.forEach((p) => p.classList.toggle("sel", p.textContent === option));
          play("tap");
          ctx.ready(true);
        },
      },
      option,
    ),
  );
  return {
    el: h("div", {}, eyebrow(step.eyebrow), promptEl(step.prompt), code, h("div", { class: "picks" }, picks)),
    check() {
      const correct = chosen === step.answer;
      blank.classList.add(correct ? "good" : "bad");
      if (!correct) blank.textContent = step.answer;
      return { tone: correct ? "good" : "bad", title: correct ? pick(GOOD_TITLES) : "No es esa", text: correct ? step.good : step.bad, scored: true, correct };
    },
    lock: () => (locked = true),
  };
}

function renderWrite(step, ctx) {
  const area = h("textarea", { class: "write", rows: 4, maxlength: 600, placeholder: step.placeholder, "aria-label": step.prompt });
  area.addEventListener("input", () => ctx.ready(area.value.trim().length >= 15));
  const body = h(
    "div",
    {},
    eyebrow(step.eyebrow),
    promptEl(step.prompt),
    area,
    h("p", { class: "hint below" }, "En la app real, la IA leerá tu explicación y te dirá qué le falta."),
  );
  return {
    el: body,
    cta: "Listo",
    check() {
      const checks = step.checklist.map((text) => {
        const item = h("button", { type: "button", class: "check-item", "aria-pressed": "false" }, h("span", { class: "box" }, icon("check", 16)), h("span", {}, text));
        item.addEventListener("click", () => {
          const on = item.getAttribute("aria-pressed") !== "true";
          item.setAttribute("aria-pressed", String(on));
          item.classList.toggle("on", on);
          if (on) play("tap");
        });
        return item;
      });
      body.replaceChildren(
        eyebrow(step.eyebrow),
        h("p", { class: "label" }, "Lo que escribiste"),
        h("blockquote", { class: "mine" }, area.value.trim()),
        h("p", { class: "label" }, "¿Incluiste esto? Márcalo"),
        h("div", { class: "checklist" }, checks),
        h("p", { class: "label" }, "Una forma de decirlo"),
        h("blockquote", { class: "example", html: fmt(step.example) }),
      );
      return { tone: "neutral", title: "Compárala con calma", text: "No hay una sola forma correcta. Lo que importa es que la idea esté.", scored: false };
    },
  };
}

function renderConnect(step, ctx) {
  let chosen = null;
  const opts = optionList(
    step.options.map((o) => h("span", { class: "opt-text two" }, h("strong", {}, o.title), h("small", {}, o.subtitle))),
    ([i]) => ((chosen = i), ctx.ready(true)),
  );
  return {
    el: h("div", {}, eyebrow(step.eyebrow, "think"), promptEl(step.prompt), opts.el),
    check() {
      opts.lock();
      const option = step.options[chosen];
      const good = option.quality === "good";
      opts.mark(chosen, good ? "good" : "partial");
      return { tone: good ? "good" : "neutral", title: good ? "Buena conexión" : "Conexión a medias", text: option.reply, scored: false };
    },
  };
}

const RENDERERS = {
  info: renderInfo,
  predict: renderPredict,
  choice: renderChoice,
  plane: renderPlane,
  sliders: renderSliders,
  analogy: renderAnalogy,
  order: renderOrder,
  fill: renderFill,
  write: renderWrite,
  connect: renderConnect,
};
// ---------- Motor de la lección ----------

let run = null;

function startLesson() {
  const ui = shell(() => {
    if (confirm("¿Salir de la lección? Se pierde el avance de esta lección.")) go("#/");
  });
  run = {
    ui,
    queue: LESSON.steps.map((step, key) => ({ step, key, retry: false })),
    pos: 0,
    firstTry: new Map(),
    requeued: new Set(),
    streak: 0,
    started: Date.now(),
  };
  showStep();
}

function record(item, correct) {
  if (!run.firstTry.has(item.key)) run.firstTry.set(item.key, correct);
  run.streak = correct ? run.streak + 1 : 0;
  run.ui.bar.classList.toggle("hot", run.streak >= 3);
  if (correct && run.streak >= 3 && run.streak % 2 === 1) toast(`${run.streak} seguidas`);
}

function showStep() {
  const { ui } = run;
  if (run.pos >= run.queue.length) return finishLesson();
  ui.setProgress(run.pos / run.queue.length);
  const item = run.queue[run.pos];
  let primary = null;
  const ctx = { ready: (v) => primary && (primary.disabled = !v) };
  const view = RENDERERS[item.step.type](item.step, ctx);
  ui.show(item.retry ? h("p", { class: "retry-tag" }, "Repaso · inténtalo otra vez") : null, view.el);

  const next = () => {
    run.pos++;
    showStep();
  };
  if (!view.check) {
    primary = dockAction(ui.dock, view.cta ?? "Continuar", next, view.ready !== false);
    return;
  }
  const onCheck = () => {
    const fb = view.check();
    if (fb.scored) record(item, fb.correct);
    play(fb.tone === "bad" ? "bad" : fb.tone === "good" ? "good" : "tap");
    view.lock?.();
    if (fb.retryInPlace) {
      dockFeedback(ui.dock, { ...fb, button: "Ajustar" }, () => {
        view.unlock?.();
        primary = dockAction(ui.dock, view.cta ?? "Comprobar", onCheck, true);
      });
      return;
    }
    if (fb.tone === "bad" && fb.scored && !run.requeued.has(item.key)) {
      run.requeued.add(item.key);
      run.queue.push({ step: item.step, key: item.key, retry: true });
      fb.note = "La repites al final de la lección.";
    }
    dockFeedback(ui.dock, { sources: item.step.sources, ...fb }, next);
  };
  primary = dockAction(ui.dock, view.cta ?? "Comprobar", onCheck, false);
}
function finishLesson() {
  const results = [...run.firstTry.values()];
  const minutes = Math.max(1, Math.round((Date.now() - run.started) / 60000));
  save({ lessonDone: true });
  play("done");
  showDone({ right: results.filter(Boolean).length, total: results.length, minutes });
}

function confetti(container) {
  const colors = ["var(--accent)", "var(--good)", "var(--deep)", "var(--animal)", "var(--food)"];
  for (let i = 0; i < 40; i++) {
    const piece = h("i", { class: "confetti" });
    piece.style.setProperty("--x", `${(Math.random() - 0.5) * 360}px`);
    piece.style.setProperty("--y", `${-90 - Math.random() * 170}px`);
    piece.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty("--d", `${1.1 + Math.random() * 0.8}s`);
    piece.style.background = colors[i % colors.length];
    container.append(piece);
  }
}

function stat(value, label) {
  return h("div", { class: "stat" }, h("strong", {}, value), h("span", {}, label));
}

function criterion(ok, label) {
  return h("li", { class: ok ? "ok" : "" }, h("span", { class: "box" }, ok ? icon("check", 14) : null), label);
}

function showDone({ right, total, minutes }) {
  const burst = h("div", { class: "burst", "aria-hidden": "true" });
  root.replaceChildren(
    h(
      "div",
      { class: "screen finish" },
      burst,
      h("div", { class: "done-badge" }, icon("check", 44)),
      h("p", { class: "eyebrow" }, "Lección completada"),
      h("h1", {}, LESSON.title),
      h("div", { class: "stats" }, stat(`${right}/${total}`, "a la primera"), stat(`${minutes} min`, "de estudio"), stat("3 de 4", "criterios")),
      h("section", { class: "block" }, h("h2", {}, "Lo que te llevas"), h("ol", { class: "ideas" }, LESSON.summary.ideas.map((t) => h("li", { html: fmt(t) })))),
      h(
        "section",
        { class: "block" },
        h("h2", {}, "Para dominarlo"),
        h("ul", { class: "criteria" }, criterion(true, "Aplicarlo"), criterion(true, "Explicarlo"), criterion(true, "Conectarlo"), criterion(false, "Recordarlo · 2 repasos, el primero mañana")),
      ),
      h("section", { class: "block next" }, h("h2", {}, "Para la próxima"), h("p", { html: fmt(LESSON.summary.next) })),
      lessonSources(),
      h("button", { class: "primary", type: "button", onclick: () => go("#/") }, "Volver al camino"),
    ),
  );
  confetti(burst);
}

/** Todas las fuentes citadas en la lección, sin repetir y en el orden en que aparecen. */
function lessonSources() {
  const ids = [...new Set(LESSON.steps.flatMap((step) => step.sources ?? []))].filter((id) => SOURCES[id]);
  if (!ids.length) return null;
  return h(
    "section",
    { class: "block" },
    h("h2", {}, "Fuentes de esta lección"),
    h("p", { class: "sources-note" }, "El contenido se contrastó con estas fuentes. Cada pantalla muestra las suyas."),
    h("ul", { class: "source-list" }, ids.map((id) => sourceItem(SOURCES[id]))),
  );
}
// ---------- Diagnóstico rápido ----------

const lessonTitle = (id) => TOPIC.lessons.find((l) => l.id === id).title;

function showDiagnostic() {
  const ui = shell(() => go("#/"));
  const known = [];
  let index = 0;

  function ask() {
    if (index >= DIAGNOSTIC.length) return result();
    ui.setProgress(index / DIAGNOSTIC.length);
    const q = DIAGNOSTIC[index];
    let primary = null;
    const opts = optionList(q.options.map((o) => o.text), (sel) => primary && (primary.disabled = sel.length === 0));
    const dontKnow = h("button", { type: "button", class: "ghost" }, "No lo sé");
    ui.show(eyebrow(`Pregunta ${index + 1} de ${DIAGNOSTIC.length}`, "soft"), promptEl(q.prompt), opts.el, dontKnow);

    const answer = (choice) => {
      opts.lock();
      dontKnow.disabled = true;
      const correct = choice !== null && q.options[choice].correct === true;
      if (choice !== null) opts.mark(choice, correct ? "good" : "partial");
      if (correct) known.push(q.lesson);
      play(correct ? "good" : "tap");
      const where = `lección ${q.lesson}: ${lessonTitle(q.lesson)}`;
      const fb = correct
        ? { tone: "good", title: "Lo sabías", text: `Lo verás más a fondo en la ${where}.` }
        : { tone: "neutral", title: choice === null ? "Sin problema" : "No era esa", text: `Lo descubres en la ${where}.` };
      dockFeedback(ui.dock, { ...fb, sources: q.sources }, () => {
        index++;
        ask();
      });
    };
    dontKnow.addEventListener("click", () => answer(null));
    primary = dockAction(ui.dock, "Comprobar", () => answer(opts.selected()[0]), false);
  }

  function result() {
    ui.setProgress(1);
    save({ diagDone: true, known });
    play("done");
    ui.show(
      h("div", { class: "done-badge small" }, icon("check", 34)),
      h("h1", { class: "result-title" }, "Listo"),
      known.length
        ? [
            h("p", { class: "lead" }, "Ya tienes una base en:"),
            h("div", { class: "chips" }, known.map((id) => h("span", { class: "chip good" }, `${id}. ${lessonTitle(id)}`))),
            h("p", { class: "hint below" }, "Igual las verás, pero irás más rápido."),
          ]
        : h("p", { class: "lead" }, "Empiezas desde cero. Mejor: todo será nuevo."),
      h("p", { class: "lead", html: fmt(`Empezamos por la base de todo: **${lessonTitle(1)}**.`) }),
    );
    dockAction(ui.dock, "Ver mi camino", () => go("#/"));
  }

  ask();
}

window.addEventListener("hashchange", route);
route();
