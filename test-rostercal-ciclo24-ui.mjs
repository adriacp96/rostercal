// Ciclo 24 — interfaz: handshake Magic completo con un padre simulado.
// El bookmarklet de magicroster (rostercal.click) abre la app en un iframe
// ?magic=true y espera este protocolo exacto (el mismo de la v2, que la
// v3.22 perdió entero — grep de magic/postMessage daba 0):
//   app carga → ROSTERCAL_BOOTED al padre
//   padre manda {type:'ROSTER_DATA', text} → app parsea, muestra la vista
//   compacta y manda ROSTERCAL_MAGIC_READY
//   Escape o clic fuera de la tarjeta → ROSTERCAL_CLOSE al padre
// Fase 1: iframe embebido (el flujo real). Fase 2: ?magic=true standalone
// (sin iframe: no hay BOOTED ni CLOSE, la vista se muestra igual).
// Fase 3 (ciclo 25): apertura directa SIN ?magic — la vista Magic es la
// principal SIEMPRE; la estándar era la web de pruebas y ya no es la cara
// de la app. En ese caso se ve además el bloque de cómo funciona.
// Los valores esperados (vuelos, layovers, destinos, horas) se calculan
// con parseRoster sobre el mismo texto, no se escriben a mano.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseRoster } from "/home/hatch/workspace/rostercal-mejorado/app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROSTER = readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8");

// --- DOM mínimo con seguimiento de clases y listeners ---
function makeEl(tag, id) {
  const listeners = {};
  const classes = new Set();
  const el = {
    tag, id: id || "", children: [], listeners, classes,
    value: "", textContent: "", hidden: false, disabled: false,
    checked: false, type: "", className: "",
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
    dispatch(ev, eventObj) { (listeners[ev] || []).forEach((fn) => fn(eventObj || { target: el })); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute() {}, focus() {}, select() {}, click() {}, remove() {},
    classList: {
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      toggle(c, f) { if (f === undefined ? !classes.has(c) : f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    scrollIntoView() {},
  };
  let _html = "";
  Object.defineProperty(el, "innerHTML", {
    get: () => _html,
    set: (v) => { _html = v; if (v === "") el.children = []; },
  });
  return el;
}

function setupStubs({ search, embedded }) {
  const byId = {};
  const tbody = makeEl("tbody");
  const docListeners = {};
  const winListeners = {};
  const posted = []; // {msg, origin} que la app manda al padre
  const shareCalls = [];
  const documentStub = {
    getElementById: (id) => (byId[id] ||= makeEl("div", id)),
    querySelector: (sel) => (sel === "#preview tbody" ? tbody : makeEl("div")),
    createElement: (tag) => makeEl(tag),
    addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
    body: makeEl("body"),
    documentElement: makeEl("html"),
  };
  const windowStub = {
    listeners: winListeners,
    addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
    dispatch(ev, eventObj) { (winListeners[ev] || []).forEach((fn) => fn(eventObj)); },
    parent: { postMessage: (msg, origin) => posted.push({ msg, origin }) },
  };
  windowStub.self = windowStub;
  windowStub.top = embedded ? {} : windowStub; // distinto de self = embebido
  globalThis.document = documentStub;
  globalThis.window = windowStub;
  Object.defineProperty(globalThis, "location", { value: { search }, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: { readText: async () => "", writeText: async () => {} },
      canShare: () => true,
      share: async (data) => { shareCalls.push(data); },
    },
    configurable: true,
  });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  globalThis.URL = { createObjectURL: () => "blob:fake", revokeObjectURL() {} };
  // Estado inicial del HTML real (ciclo 25): la vista estándar empieza
  // oculta (atributo hidden), la Magic es la principal y está visible; el
  // botón Volver, el bloque de cómo funciona y el pegado manual empiezan
  // ocultos (hidden en index.html).
  documentStub.getElementById("standard-ui-view").hidden = true;
  documentStub.getElementById("btn-back-magic").hidden = true;
  documentStub.getElementById("resultCard").hidden = true;
  documentStub.getElementById("magic-howto").hidden = true;
  documentStub.getElementById("magic-manual-box").hidden = true;
  // El botón de exportar lleva disabled en el HTML hasta que hay datos.
  documentStub.getElementById("magic-btn-export").disabled = true;
  return { byId, tbody, docListeners, winListeners, posted, shareCalls, documentStub, windowStub };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());
const postedTypes = (ctx) => ctx.posted.map((p) => p.msg.type);
const countType = (ctx, t) => postedTypes(ctx).filter((x) => x === t).length;

// Valores esperados del roster de diciembre 2026 (calculados, no a mano).
const parsed = parseRoster(ROSTER, { defaultYear: 2026, defaultMonth: 11 });
const expFlights = parsed.events.filter((e) => e.kind === "flight");
const expLayovers = parsed.events.filter((e) => e.kind === "layover");
const expTurnarounds = parsed.events.filter((e) => e.kind === "turnaround");
const expOff = parsed.events.filter((e) => e.category === "off" && e.isAllDay);
let expMs = 0;
for (const f of expFlights) if (f.startUtc && f.endUtc) expMs += f.endUtc - f.startUtc;
const expHours = Math.floor(expMs / 3600000);
const expDests = [];
for (const f of expFlights) if (f.destination && f.destination !== "DXB" && !expDests.includes(f.destination)) expDests.push(f.destination);

// ================= FASE 1: embebido (?magic=true en iframe) =================
const ctx = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href);
fireDomReady(ctx);
ctx.byId["opt-layover"] = ctx.documentStub.getElementById("opt-layover");
ctx.byId["opt-layover"].checked = true;

// 1) Al cargar, la app avisa BOOTED al padre (y solo eso).
check("Magic embebido: BOOTED al cargar", countType(ctx, "ROSTERCAL_BOOTED") === 1, JSON.stringify(postedTypes(ctx)));
check("Magic embebido: vista Magic visible", ctx.byId["magic-mode-view"].hidden === false);
check("Magic embebido: vista estándar oculta", ctx.byId["standard-ui-view"].hidden === true);
check("Magic embebido: html con is-magic-mode", ctx.documentStub.documentElement.classes.has("is-magic-mode"));
check("Magic embebido: body transparente", ctx.documentStub.body.classes.has("magic-transparent"));
check("Magic embebido: sin READY antes de los datos", countType(ctx, "ROSTERCAL_MAGIC_READY") === 0);

// 2) El padre manda ROSTER_DATA con el roster real de diciembre 2026.
ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER } });
await sleep(50);
check("Handshake: MAGIC_READY tras ROSTER_DATA", countType(ctx, "ROSTERCAL_MAGIC_READY") === 1, JSON.stringify(postedTypes(ctx)));
check("Handshake: vista con magic-ready", ctx.byId["magic-mode-view"].classes.has("magic-ready"));
check("Magic embebido: cómo funciona oculto (ya llegó por el marcador)", ctx.byId["magic-howto"].hidden === true);
check("Magic embebido: fondo blur oculto (lo pone el host)", ctx.byId["magic-bg-blur"].hidden === true);
check("Handshake: título Diciembre 2026", ctx.byId["magic-month-title"].textContent === "Diciembre 2026", ctx.byId["magic-month-title"].textContent);
check("Handshake: stat vuelos", ctx.byId["stat-flights"].textContent === String(expFlights.length), `${ctx.byId["stat-flights"].textContent} vs ${expFlights.length}`);
check("Handshake: stat horas de servicio", ctx.byId["stat-hours"].textContent === `${expHours}h`, `${ctx.byId["stat-hours"].textContent} vs ${expHours}h`);
check("Handshake: stat layovers", ctx.byId["stat-layovers"].textContent === String(expLayovers.length), `${ctx.byId["stat-layovers"].textContent} vs ${expLayovers.length}`);
check("Handshake: stat turnarounds (aparte de layovers)", ctx.byId["stat-turnarounds"].textContent === String(expTurnarounds.length), `${ctx.byId["stat-turnarounds"].textContent} vs ${expTurnarounds.length}`);
check("Handshake: stat libres", ctx.byId["stat-off"].textContent === String(expOff.length), `${ctx.byId["stat-off"].textContent} vs ${expOff.length}`);
check("Handshake: stat eventos", ctx.byId["stat-events"].textContent === String(parsed.events.length), `${ctx.byId["stat-events"].textContent} vs ${parsed.events.length}`);
check("Handshake: destino principal LAX / Los Ángeles", ctx.byId["magic-dest-code"].textContent === "LAX" && ctx.byId["magic-dest-city"].textContent === "Los Ángeles", `${ctx.byId["magic-dest-code"].textContent} ${ctx.byId["magic-dest-city"].textContent}`);
check("Handshake: resumen de destinos", ctx.byId["magic-route-summary"].textContent === `${expDests.length} destinos · ${expDests.slice(0, 3).join(" · ")}`, ctx.byId["magic-route-summary"].textContent);
check("Handshake: vista previa con los 24 eventos", ctx.tbody.children.length === parsed.events.length, `filas=${ctx.tbody.children.length}`);
check("Handshake: .ics con EK185", ctx.byId["icsOut"].value.includes("EK185"));
check("Handshake: export Magic activado", ctx.byId["magic-btn-export"].disabled === false);
check("Handshake: el texto queda en el cuadro", ctx.byId["input"].value === ROSTER);

// 3) Repetido y vacío: se ignoran, sin segundo READY.
ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER } });
ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "   " } });
ctx.windowStub.dispatch("message", { data: { type: "OTRO", text: ROSTER } });
await sleep(30);
check("Handshake: ROSTER_DATA repetido/vacío no re-avisa", countType(ctx, "ROSTERCAL_MAGIC_READY") === 1, JSON.stringify(postedTypes(ctx)));

// 4) Escape → CLOSE; otra tecla → nada.
ctx.windowStub.dispatch("keydown", { key: "Enter" });
check("Escape: otra tecla no cierra", countType(ctx, "ROSTERCAL_CLOSE") === 0);
ctx.windowStub.dispatch("keydown", { key: "Escape" });
check("Escape: ROSTERCAL_CLOSE al padre", countType(ctx, "ROSTERCAL_CLOSE") === 1, JSON.stringify(postedTypes(ctx)));

// 5) Clic fuera de la tarjeta → CLOSE; clic en la tarjeta → nada.
const before = countType(ctx, "ROSTERCAL_CLOSE");
ctx.byId["magic-mode-view"].listeners["click"][0]({ target: ctx.byId["magic-mode-view"] });
check("Clic fuera: ROSTERCAL_CLOSE al padre", countType(ctx, "ROSTERCAL_CLOSE") === before + 1);
const card = makeEl("div");
ctx.byId["magic-mode-view"].listeners["click"][0]({ target: card });
check("Clic en la tarjeta: no cierra", countType(ctx, "ROSTERCAL_CLOSE") === before + 1);

// 6) Revisar eventos ↔ volver a Magic.
ctx.byId["magic-btn-review"].dispatch("click");
check("Revisar: vista estándar visible", ctx.byId["standard-ui-view"].hidden === false);
check("Revisar: vista Magic oculta", ctx.byId["magic-mode-view"].hidden === true);
check("Revisar: botón Volver visible", ctx.byId["btn-back-magic"].hidden === false);
check("Revisar: fondo sólido en el iframe", ctx.documentStub.body.classes.has("magic-review-embedded"));
ctx.byId["btn-back-magic"].dispatch("click");
check("Volver: vista Magic visible", ctx.byId["magic-mode-view"].hidden === false);
check("Volver: vista estándar oculta", ctx.byId["standard-ui-view"].hidden === true);
check("Volver: botón Volver oculto", ctx.byId["btn-back-magic"].hidden === true);

// 7) Exportar desde Magic comparte el .ics (Web Share, como Importar).
ctx.byId["magic-btn-export"].dispatch("click");
await sleep(30);
check("Export Magic: se comparte 1 archivo", ctx.shareCalls.length === 1, `share=${ctx.shareCalls.length}`);
check("Export Magic: nombre Emirates-Roster-2026-12.ics", ctx.shareCalls[0]?.files?.[0]?.name === "Emirates-Roster-2026-12.ics", ctx.shareCalls[0]?.files?.[0]?.name);

// 8) La interfaz v3.45: versión, vista Magic en el HTML y sin URLs externas.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html pie v3.45", html.includes("RosterCal v3.45"));
check("index.html tiene #magic-mode-view con sus estadísticas", html.includes('id="magic-mode-view"') && html.includes('id="stat-flights"') && html.includes('id="magic-month-title"') && html.includes('id="magic-btn-export"') && html.includes('id="magic-btn-review"') && html.includes('id="btn-back-magic"'));
check("index.html menciona el marcador Magic de rostercal.click", html.includes("rostercal.click") && html.includes("Magic Roster"));
check("index.html tiene #standard-ui-view", html.includes('id="standard-ui-view"'));
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("sw.js versión de caché v3.45", sw.includes("rostercal-v3.45"));
const uiSrc = readFileSync(`${DIR}/ui.js`, "utf8");
check("ui.js sin URLs externas ni supabase", !uiSrc.includes("supabase") && !/https?:\/\//.test(uiSrc));
check("ui.js: protocolo Magic presente", uiSrc.includes("ROSTERCAL_BOOTED") && uiSrc.includes("ROSTER_DATA") && uiSrc.includes("ROSTERCAL_MAGIC_READY") && uiSrc.includes("ROSTERCAL_CLOSE") && uiSrc.includes('get("magic")'));

// ================= FASE 2: standalone (?magic=true sin iframe) =================
const ctx2 = setupStubs({ search: "?magic=true", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?standalone=1");
fireDomReady(ctx2);
await sleep(30); // signalMagicReady usa doble rAF como en la v2
ctx2.byId["opt-layover"] = ctx2.documentStub.getElementById("opt-layover");
ctx2.byId["opt-layover"].checked = true;
check("Standalone: sin BOOTED (no hay padre)", countType(ctx2, "ROSTERCAL_BOOTED") === 0, JSON.stringify(postedTypes(ctx2)));
check("Standalone: vista Magic visible", ctx2.byId["magic-mode-view"].hidden === false);
check("Standalone: vista estándar oculta", ctx2.byId["standard-ui-view"].hidden === true);
check("Standalone: vista marcada lista", ctx2.byId["magic-mode-view"].classes.has("magic-ready"));
check("Standalone: sin listener de cierre en la vista", !(ctx2.byId["magic-mode-view"].listeners["click"] || []).length);
ctx2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER } });
await sleep(50);
check("Standalone: ROSTER_DATA parsea igual", ctx2.tbody.children.length === parsed.events.length, `filas=${ctx2.tbody.children.length}`);
check("Standalone: título Diciembre 2026", ctx2.byId["magic-month-title"].textContent === "Diciembre 2026", ctx2.byId["magic-month-title"].textContent);
check("Standalone: sigue sin mandar nada al padre", ctx2.posted.length === 0, JSON.stringify(postedTypes(ctx2)));

// 9) Apertura directa SIN ?magic (ciclo 25): la vista Magic sigue siendo
// la principal; la estándar (la web de pruebas) no es la cara de la app.
// Se ve el bloque de cómo funciona (ir a rostercal.click, instalar el
// marcador, abrir el roster y pulsarlo) y el fondo blur propio.
const ctx3 = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?normal=1");
fireDomReady(ctx3);
await sleep(30); // signalMagicReady usa doble rAF como en la v2
check("Directa sin ?magic: vista Magic visible", ctx3.documentStub.getElementById("magic-mode-view").hidden === false);
check("Directa sin ?magic: vista estándar oculta", ctx3.documentStub.getElementById("standard-ui-view").hidden === true);
check("Directa sin ?magic: vista marcada lista", ctx3.documentStub.getElementById("magic-mode-view").classes.has("magic-ready"));
check("Directa sin ?magic: cómo funciona visible", ctx3.documentStub.getElementById("magic-howto").hidden === false);
check("Directa sin ?magic: fondo blur propio visible", ctx3.documentStub.getElementById("magic-bg-blur").hidden === false);
check("Directa sin ?magic: sin mensajes al padre", ctx3.posted.length === 0);

console.log(failures === 0 ? "TODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 24) PASAN" : `${failures} FALLOS EN LA INTERFAZ (CICLO 24)`);
process.exit(failures === 0 ? 0 : 1);
