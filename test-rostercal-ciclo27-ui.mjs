// Ciclo 27 — interfaz: tras Limpiar (o convertir con el cuadro vacío),
// la tarjeta Magic se pone a cero en vez de quedarse con las estadísticas
// del roster anterior. El fallo lo cazó la sonda de UI del ciclo 27:
// tras Limpiar, la tarjeta seguía mostrando 24 eventos con Importar
// activado, pero al pulsarlo no pasaba nada (importICS rechaza el .ics
// vacío en silencio) — un botón muerto. También se fija la gramática
// del subtítulo ("1 evento ... verificado", antes "1 eventos ...") y el
// título del mes, que volvía a "Esperando tu roster…".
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

// --- DOM mínimo con seguimiento de clases y listeners (igual que ciclo 24/25/26) ---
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
  documentStub.getElementById("opt-layover").checked = true;
  return { byId, tbody, docListeners, winListeners, posted, shareCalls, documentStub, windowStub };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

// ============ FASE A: ROSTER_DATA y luego Limpiar (el fallo del ciclo 27) ============
const ctx = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c27a");
fireDomReady(ctx);
await sleep(30);
ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("A1 Magic: tras ROSTER_DATA dic, stats 24/6", ctx.byId["stat-events"].textContent === "24" && ctx.byId["stat-flights"].textContent === "6", `${ctx.byId["stat-events"].textContent}/${ctx.byId["stat-flights"].textContent}`);
check("A1 Magic: export activado tras ROSTER_DATA", ctx.byId["magic-btn-export"].disabled === false);
check("A1 Magic: título del mes Diciembre 2026", ctx.byId["magic-month-title"].textContent === "Diciembre 2026", ctx.byId["magic-month-title"].textContent);
ctx.byId["btn-clear"].dispatch("click");
check("A2 Limpiar: stat eventos a 0 (no 24 obsoleto)", ctx.byId["stat-events"].textContent === "0", ctx.byId["stat-events"].textContent);
check("A2 Limpiar: stat vuelos a 0", ctx.byId["stat-flights"].textContent === "0", ctx.byId["stat-flights"].textContent);
check("A2 Limpiar: export desactivado", ctx.byId["magic-btn-export"].disabled === true);
check("A2 Limpiar: título del mes vuelve a \"Esperando tu roster…\"", ctx.byId["magic-month-title"].textContent === "Esperando tu roster…", ctx.byId["magic-month-title"].textContent);
check("A2 Limpiar: destino vuelve a INTL / Global Network", ctx.byId["magic-dest-code"].textContent === "INTL" && ctx.byId["magic-dest-city"].textContent === "Global Network", `${ctx.byId["magic-dest-code"].textContent}/${ctx.byId["magic-dest-city"].textContent}`);
check("A2 Limpiar: subtítulo avisa que no hay eventos", ctx.byId["magic-subtitle"].textContent.startsWith("No se detectó ningún evento"), ctx.byId["magic-subtitle"].textContent);
check("A2 Limpiar: .ics vacío", ctx.byId["icsOut"].value === "");
ctx.byId["magic-btn-export"].dispatch("click");
await sleep(30);
check("A3 export tras Limpiar: no comparte nada (botón no muerto)", ctx.shareCalls.length === 0, `share=${ctx.shareCalls.length}`);
ctx.byId["input"].value = ONE;
ctx.byId["btn-convert"].dispatch("click");
await sleep(50);
check("A4 convertir 1 vuelo tras limpiar: stats 1/1", ctx.byId["stat-events"].textContent === "1" && ctx.byId["stat-flights"].textContent === "1", `${ctx.byId["stat-events"].textContent}/${ctx.byId["stat-flights"].textContent}`);
check("A4 convertir 1 vuelo: subtítulo \"1 evento ... verificado\"", ctx.byId["magic-subtitle"].textContent === "1 evento de calendario verificado con husos horarios reales.", ctx.byId["magic-subtitle"].textContent);
check("A4 convertir 1 vuelo: export activado", ctx.byId["magic-btn-export"].disabled === false);
ctx.byId["input"].value = "";
ctx.byId["btn-convert"].dispatch("click");
await sleep(50);
check("A5 convertir vacío: stats a 0", ctx.byId["stat-events"].textContent === "0" && ctx.byId["stat-flights"].textContent === "0", `${ctx.byId["stat-events"].textContent}/${ctx.byId["stat-flights"].textContent}`);
check("A5 convertir vacío: export desactivado", ctx.byId["magic-btn-export"].disabled === true);
check("A5 convertir vacío: título \"Esperando tu roster…\"", ctx.byId["magic-month-title"].textContent === "Esperando tu roster…", ctx.byId["magic-month-title"].textContent);

// ============ FASE B: segundo ROSTER_DATA, ilegible, libres, inbound, cancelado ============
const ctxB = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c27b");
fireDomReady(ctxB);
await sleep(30);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B1 primer ROSTER_DATA: 24 eventos", ctxB.byId["stat-events"].textContent === "24", ctxB.byId["stat-events"].textContent);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ONE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B2 segundo ROSTER_DATA distinto: stats 1/1 (no 24 obsoleto)", ctxB.byId["stat-events"].textContent === "1" && ctxB.byId["stat-flights"].textContent === "1", `${ctxB.byId["stat-events"].textContent}/${ctxB.byId["stat-flights"].textContent}`);
check("B2 segundo ROSTER_DATA: 1 fila en la vista previa", ctxB.tbody.children.length === 1, `filas=${ctxB.tbody.children.length}`);
check("B2 segundo ROSTER_DATA: subtítulo en singular", ctxB.byId["magic-subtitle"].textContent === "1 evento de calendario verificado con husos horarios reales.", ctxB.byId["magic-subtitle"].textContent);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "hola, esto no es un roster" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B3 ROSTER_DATA ilegible: stats 0", ctxB.byId["stat-events"].textContent === "0" && ctxB.byId["stat-flights"].textContent === "0", `${ctxB.byId["stat-events"].textContent}/${ctxB.byId["stat-flights"].textContent}`);
check("B3 ROSTER_DATA ilegible: export desactivado", ctxB.byId["magic-btn-export"].disabled === true);
check("B3 ROSTER_DATA ilegible: título \"Esperando tu roster…\"", ctxB.byId["magic-month-title"].textContent === "Esperando tu roster…", ctxB.byId["magic-month-title"].textContent);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "04-Dec-26 XX\n06-Dec-26 LV" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B4 solo XX/LV: 2 eventos, 0 vuelos, \"2 duties verificados\"", ctxB.byId["stat-events"].textContent === "2" && ctxB.byId["stat-flights"].textContent === "0" && ctxB.byId["magic-route-summary"].textContent === "2 duties verificados", ctxB.byId["magic-route-summary"]?.textContent);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "14-Dec-26 EK186 BCN 15:30 DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B5 solo inbound EK186: 1 vuelo, destino INTL", ctxB.byId["stat-flights"].textContent === "1" && ctxB.byId["magic-dest-code"].textContent === "INTL" && ctxB.byId["magic-dest-city"].textContent === "Global Network", ctxB.byId["magic-dest-code"].textContent);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Cancelled" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B6 vuelo cancelado: 0 eventos y aviso de cancelado", ctxB.byId["stat-events"].textContent === "0" && (ctxB.byId["warnings"]?.innerHTML || "").toLowerCase().includes("cancelado"), ctxB.byId["warnings"]?.innerHTML);
check("B6 vuelo cancelado: export desactivado", ctxB.byId["magic-btn-export"].disabled === true);

// ============ FASE C: ?roster= + ?magic=true combinados ============
const ctxC = setupStubs({ search: `?roster=${encodeURIComponent(ONE)}&magic=true`, embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c27c");
fireDomReady(ctxC);
await sleep(450);
check("C1 ?roster=+?magic: 1 vuelo en stats", ctxC.byId["stat-flights"].textContent === "1" && ctxC.byId["stat-events"].textContent === "1", `${ctxC.byId["stat-events"].textContent}/${ctxC.byId["stat-flights"].textContent}`);
check("C1 ?roster=+?magic: título Diciembre 2026", ctxC.byId["magic-month-title"].textContent === "Diciembre 2026", ctxC.byId["magic-month-title"].textContent);
check("C1 ?roster=+?magic: sin BOOTED (standalone)", ctxC.posted.length === 0, `posted=${ctxC.posted.length}`);

// ============ FASE D: versión v3.27 y sin nada externo ============
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("D1 pie con v3.27", idx.includes("RosterCal v3.27 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("D2 caché del service worker v3.27", sw.includes('"rostercal-v3.27"'));
check("D3 .ics de ejemplo con PRODID v3.27", ics.includes("PRODID:-//RosterCal v3.27//Emirates Crew Schedule//EN"));
check("D4 pista menciona los formatos nuevos (local, Dep 08:15, from/to)", idx.includes("08:15 local") && idx.includes("Dep 08:15 EK185") && idx.includes("from DXB to BCN"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("D5 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 27 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 27 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
