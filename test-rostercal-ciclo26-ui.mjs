// Ciclo 26 — interfaz: ?roster= del Atajo de iOS actualiza la vista
// Magic, convertir desde "Revisar eventos" también, y el toast por
// encima de la tarjeta. El fallo de ?roster= lo cazó el arnés DOM del
// ciclo 26: convert() corría y la vista previa tenía 24 filas, pero
// updateMagicStats() nunca se llamaba, así que la tarjeta mostraba 0
// eventos, el botón de importar seguía desactivado y el cómo funciona
// seguía visible. El toast invisible lo cazó la misma sonda: .toast
// tenía z-index 50 y #magic-mode-view 100, así que los avisos de
// "Compartido" quedaban tapados por la tarjeta.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROSTER = readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8");
const ONE = "13-Dec-26 EK185 DXB 08:15 BCN 12:50";

// --- DOM mínimo con seguimiento de clases y listeners (igual que ciclo 24/25) ---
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
  const posted = [];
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
  windowStub.top = embedded ? {} : windowStub;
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
  documentStub.getElementById("standard-ui-view").hidden = true;
  documentStub.getElementById("btn-back-magic").hidden = true;
  documentStub.getElementById("resultCard").hidden = true;
  documentStub.getElementById("magic-howto").hidden = true;
  documentStub.getElementById("magic-manual-box").hidden = true;
  documentStub.getElementById("magic-btn-export").disabled = true;
  // El HTML real lleva opt-layover marcado por defecto: tiene que estar
  // marcado ANTES de que corra convert() (a los 300 ms con ?roster=),
  // o los 2 layovers no se crean y salen 22 eventos en vez de 24.
  documentStub.getElementById("opt-layover").checked = true;
  return { byId, tbody, docListeners, winListeners, posted, shareCalls, documentStub, windowStub };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

// ============ FASE A: ?roster= del Atajo de iOS (el fallo del ciclo 26) ============
const ctx = setupStubs({ search: `?roster=${encodeURIComponent(ROSTER)}`, embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c26roster");
fireDomReady(ctx);
await sleep(450); // convert() corre a los 300 ms
check("?roster=: 24 eventos en la vista previa", ctx.tbody.children.length === 24, `filas=${ctx.tbody.children.length}`);
check("?roster=: stat vuelos 6", ctx.byId["stat-flights"].textContent === "6", ctx.byId["stat-flights"].textContent);
check("?roster=: stat eventos 24", ctx.byId["stat-events"].textContent === "24", ctx.byId["stat-events"].textContent);
check("?roster=: stat horas", ctx.byId["stat-hours"].textContent !== "0h" && ctx.byId["stat-hours"].textContent !== "", ctx.byId["stat-hours"].textContent);
check("?roster=: export activado", ctx.byId["magic-btn-export"].disabled === false);
check("?roster=: cómo funciona oculto (ya hay datos)", ctx.byId["magic-howto"].hidden === true);
check("?roster=: subtítulo con 24 eventos", ctx.byId["magic-subtitle"].textContent === "24 eventos de calendario verificados con husos horarios reales.", ctx.byId["magic-subtitle"].textContent);
check("?roster=: título del mes Diciembre 2026", ctx.byId["magic-month-title"].textContent === "Diciembre 2026", ctx.byId["magic-month-title"].textContent);
check("?roster=: .ics con EK185", ctx.byId["icsOut"].value.includes("EK185"));

// ============ FASE B: ?roster= ilegible no esconde las instrucciones ============
const ctxB = setupStubs({ search: `?roster=${encodeURIComponent("hola, esto no es un roster")}`, embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c26roster-bad");
fireDomReady(ctxB);
await sleep(450);
check("?roster= malo: 0 eventos en la vista previa", ctxB.tbody.children.length === 0, `filas=${ctxB.tbody.children.length}`);
check("?roster= malo: stats en 0", ctxB.byId["stat-flights"].textContent === "0" && ctxB.byId["stat-events"].textContent === "0", `${ctxB.byId["stat-flights"].textContent}/${ctxB.byId["stat-events"].textContent}`);
check("?roster= malo: export sigue desactivado", ctxB.byId["magic-btn-export"].disabled === true);
check("?roster= malo: cómo funciona sigue visible", ctxB.byId["magic-howto"].hidden === false);
check("?roster= malo: subtítulo avisa que no hay eventos", ctxB.byId["magic-subtitle"].textContent.startsWith("No se detectó ningún evento"), ctxB.byId["magic-subtitle"].textContent);

// ============ FASE C: convertir desde Revisar eventos actualiza la Magic ============
const ctxC = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c26review");
fireDomReady(ctxC);
await sleep(30);
ctxC.byId["magic-btn-manual"].dispatch("click");
ctxC.byId["magic-manual-input"].value = ROSTER;
ctxC.byId["magic-btn-manual-go"].dispatch("click");
await sleep(50);
check("Revisar: pegado manual da 24 eventos", ctxC.tbody.children.length === 24 && ctxC.byId["stat-events"].textContent === "24", `filas=${ctxC.tbody.children.length}`);
ctxC.byId["magic-btn-review"].dispatch("click");
check("Revisar: estándar visible", ctxC.byId["standard-ui-view"].hidden === false);
ctxC.byId["input"].value = ONE;
ctxC.byId["btn-convert"].dispatch("click");
await sleep(50);
check("Revisar: generar con 1 vuelo deja 1 fila", ctxC.tbody.children.length === 1, `filas=${ctxC.tbody.children.length}`);
ctxC.byId["btn-back-magic"].dispatch("click");
check("Revisar: al volver, stat vuelos 1 (no 6 obsoleto)", ctxC.byId["stat-flights"].textContent === "1", ctxC.byId["stat-flights"].textContent);
check("Revisar: al volver, stat eventos 1", ctxC.byId["stat-events"].textContent === "1", ctxC.byId["stat-events"].textContent);
check("Revisar: al volver, subtítulo con 1 evento", ctxC.byId["magic-subtitle"].textContent === "1 eventos de calendario verificados con husos horarios reales.", ctxC.byId["magic-subtitle"].textContent);
check("Revisar: al volver, export sigue activado", ctxC.byId["magic-btn-export"].disabled === false);

// ============ FASE D: toast por encima de la tarjeta Magic ============
const css = readFileSync(`${DIR}/styles.css`, "utf8");
const toastZ = Number(css.match(/\.toast\s*\{[^}]*z-index:\s*(\d+)/s)?.[1]);
const magicZ = Number(css.match(/#magic-mode-view\s*\{[^}]*z-index:\s*(\d+)/s)?.[1]);
check("Toast: z-index 200", toastZ === 200, `z=${toastZ}`);
check("Toast: por encima de la vista Magic (100)", Number.isFinite(toastZ) && Number.isFinite(magicZ) && toastZ > magicZ, `toast=${toastZ} magic=${magicZ}`);

// ============ FASE E: versión v3.25, 238 aeropuertos, sin fugas ============
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("HTML: pie v3.25", html.includes("RosterCal v3.25"));
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("sw.js: caché rostercal-v3.25", sw.includes("rostercal-v3.25"));
const icsFile = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo en disco: PRODID v3.25 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.25//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);
const airportsSrc = readFileSync(`${DIR}/airports.js`, "utf8");
check("airports.js: OPO presente", airportsSrc.includes("OPO: { city: \"Oporto\", iana: \"Europe/Lisbon\" }"));
for (const f of ["app.js", "ui.js", "airports.js", "event_codes.js", "index.html", "styles.css", "sw.js", "bookmarklet.js", "manifest.json"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f}: sin supabase`, !src.toLowerCase().includes("supabase"));
  check(`${f}: sin URLs externas (salvo rostercal.click y namespace SVG)`, !src.replace(/https:\/\/rostercal\.click/g, "").replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "").match(/https?:\/\//));
}

console.log(failures === 0 ? "TODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 26) PASAN" : `${failures} FALLOS EN LA INTERFAZ (CICLO 26)`);
process.exit(failures === 0 ? 0 : 1);
