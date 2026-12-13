// Ciclo 28 — interfaz: el cuadro de pegado manual de Magic se limpia
// tras generar (antes quedaba el texto viejo en el cuadro y se podía
// volver a importar el mismo roster por despiste), y el marcador
// "Roster → Calendario" ya no dice "pulsa Pegar roster y generar"
// (ese botón no es la cara de la app: la cara es la tarjeta Magic, y
// el pegado manual vive en "¿No llegó el roster? Pégalo a mano").
// Además fija por la cara de Magic los dos arreglos del parser del
// ciclo: el rango con el código delante y las etiquetas Dep/Arr delante
// del número. Harness DOM mínimo copiado de la suite del ciclo 27.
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
const RANGE = "LV 06-Dec-26 – 11-Dec-26";
const LABELLED = "Dep 08:15 Arr 12:50 EK185 DXB BCN 13-Dec-26";

// --- DOM mínimo con seguimiento de clases y listeners (igual que ciclo 27) ---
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
  const clipboardWrites = [];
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
      clipboard: { readText: async () => "", writeText: async (t) => { clipboardWrites.push(t); } },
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
  return { byId, tbody, docListeners, winListeners, posted, shareCalls, clipboardWrites, documentStub, windowStub };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

// ============ FASE A: pegado manual en Magic se limpia tras generar ============
const ctx = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c28a");
fireDomReady(ctx);
await sleep(30);
ctx.byId["magic-btn-manual"].dispatch("click");
check("A1 abrir el cuadro manual: se muestra", ctx.byId["magic-manual-box"].hidden === false, `hidden=${ctx.byId["magic-manual-box"].hidden}`);
ctx.byId["magic-manual-input"].value = ONE;
ctx.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("A2 pegar 1 vuelo: stats 1/1", ctx.byId["stat-events"].textContent === "1" && ctx.byId["stat-flights"].textContent === "1", `${ctx.byId["stat-events"].textContent}/${ctx.byId["stat-flights"].textContent}`);
check("A2 pegar 1 vuelo: el cuadro se vacía tras generar", ctx.byId["magic-manual-input"].value === "", JSON.stringify(ctx.byId["magic-manual-input"].value));
check("A2 pegar 1 vuelo: el cuadro se cierra tras generar", ctx.byId["magic-manual-box"].hidden === true, `hidden=${ctx.byId["magic-manual-box"].hidden}`);
check("A2 pegar 1 vuelo: export activado", ctx.byId["magic-btn-export"].disabled === false);
ctx.byId["magic-btn-manual"].dispatch("click");
ctx.byId["magic-manual-input"].value = RANGE;
ctx.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("A3 pegar rango LV: 6 eventos y 0 vuelos", ctx.byId["stat-events"].textContent === "6" && ctx.byId["stat-flights"].textContent === "0", `${ctx.byId["stat-events"].textContent}/${ctx.byId["stat-flights"].textContent}`);
check("A3 pegar rango LV: el cuadro se vacía otra vez", ctx.byId["magic-manual-input"].value === "", JSON.stringify(ctx.byId["magic-manual-input"].value));
check("A3 pegar rango LV: 6 filas en la vista previa", ctx.tbody.children.length === 6, `filas=${ctx.tbody.children.length}`);
check("A3 pegar rango LV: \"6 duties verificados\"", ctx.byId["magic-route-summary"].textContent === "6 duties verificados", ctx.byId["magic-route-summary"]?.textContent);

// ============ FASE B: el marcador ya no manda a un botón que no existe ============
const bmFile = readFileSync(`${DIR}/bookmarklet.js`, "utf8");
const uiFile = readFileSync(`${DIR}/ui.js`, "utf8");
const bmLine = bmFile.split("\n").find((l) => l.startsWith("javascript:")) || "";
const bmInUi = (uiFile.match(/const BOOKMARKLET = "(.*?)";/) || [])[1] || "";
check("B1 bookmarklet.js dice \"¿No llegó el roster? Pégalo a mano\"", bmFile.includes("¿No llegó el roster? Pégalo a mano"));
check("B1 bookmarklet.js ya no dice \"pulsa Pegar roster y generar\"", !bmFile.includes("pulsa Pegar roster y generar"));
check("B1 ui.js BOOKMARKLET ya no dice \"pulsa Pegar roster y generar\"", !uiFile.includes("pulsa Pegar roster y generar"));
check("B1 ui.js BOOKMARKLET es el mismo código que bookmarklet.js", bmInUi === bmLine, `ui=${bmInUi.length} file=${bmLine.length}`);
ctx.byId["btn-bookmarklet"].dispatch("click");
await sleep(30);
check("B2 copiar el marcador: 1 llamada al portapapeles", ctx.clipboardWrites.length === 1, `writes=${ctx.clipboardWrites.length}`);
check("B2 copiar el marcador: es el código javascript: correcto", (ctx.clipboardWrites[0] || "").startsWith("javascript:") && (ctx.clipboardWrites[0] || "").includes("¿No llegó el roster? Pégalo a mano"), (ctx.clipboardWrites[0] || "").slice(0, 40));

// ============ FASE C: ROSTER_DATA con los formatos nuevos del ciclo ============
const ctxC = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c28c");
fireDomReady(ctxC);
await sleep(30);
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: RANGE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C1 ROSTER_DATA rango con código delante: 6 eventos", ctxC.byId["stat-events"].textContent === "6" && ctxC.byId["stat-flights"].textContent === "0", `${ctxC.byId["stat-events"].textContent}/${ctxC.byId["stat-flights"].textContent}`);
check("C1 ROSTER_DATA rango: export activado", ctxC.byId["magic-btn-export"].disabled === false);
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: LABELLED }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C2 ROSTER_DATA Dep/Arr delante: 1 vuelo a BCN", ctxC.byId["stat-flights"].textContent === "1" && ctxC.byId["magic-dest-code"].textContent === "BCN" && ctxC.byId["magic-dest-city"].textContent === "Barcelona", `${ctxC.byId["magic-dest-code"].textContent}/${ctxC.byId["magic-dest-city"].textContent}`);
check("C2 ROSTER_DATA Dep/Arr delante: stats 1/1", ctxC.byId["stat-events"].textContent === "1", ctxC.byId["stat-events"].textContent);
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C3 ROSTER_DATA diciembre: 24 eventos y 6 vuelos", ctxC.byId["stat-events"].textContent === "24" && ctxC.byId["stat-flights"].textContent === "6", `${ctxC.byId["stat-events"].textContent}/${ctxC.byId["stat-flights"].textContent}`);
check("C3 ROSTER_DATA diciembre: título Diciembre 2026", ctxC.byId["magic-month-title"].textContent === "Diciembre 2026", ctxC.byId["magic-month-title"].textContent);

// ============ FASE D: versión v3.45, pista y sin nada externo ============
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("D1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("D2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("D3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("D4 pista menciona los formatos nuevos del ciclo", idx.includes("LV 06-Dec-26 – 11-Dec-26") && idx.includes("December 6 - 11, 2026 LV") && idx.includes("Dep 08:15 Arr 12:50 EK185 DXB BCN"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("D5 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 28 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 28 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
