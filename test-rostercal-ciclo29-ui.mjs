// Ciclo 29 — interfaz: deseleccionar todo en Revisar eventos ya no
// deja el botón de exportar de Magic activado ni comparte un .ics
// vacío; Revisar eventos ya no muestra la web de pruebas (solo la
// vista previa, con aviso de vacío si no hay resultado); el cuadro
// manual de Magic tiene botón de pegar del portapapeles y el marcador
// plan B se copia desde la tarjeta. Harness DOM mínimo copiado de la
// suite del ciclo 28.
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

// querySelector por clase para las secciones de la vista estándar
function setupStubs({ search, embedded }) {
  const byId = {};
  const tbody = makeEl("tbody");
  const sections = {};
  const docListeners = {};
  const winListeners = {};
  const posted = [];
  const shareCalls = [];
  const clipboardWrites = [];
  let clipboardText = "";
  const documentStub = {
    getElementById: (id) => (byId[id] ||= makeEl("div", id)),
    querySelector: (sel) => {
      if (sel === "#preview tbody") return tbody;
      return sections[sel] || (sections[sel] = makeEl("section"));
    },
    querySelectorAll: () => [],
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
      clipboard: {
        readText: async () => clipboardText,
        writeText: async (t) => { clipboardWrites.push(t); },
      },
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
  return { byId, tbody, sections, docListeners, winListeners, posted, shareCalls, clipboardWrites, documentStub, windowStub, setClipboard: (t) => { clipboardText = t; } };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());
const idx = readFileSync(`${DIR}/index.html`, "utf8");

// ============ FASE A: Revisar eventos sin roster ============
const ctx = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29a");
fireDomReady(ctx);
await sleep(30);
check("A0 al abrir: vista Magic visible, estándar oculta", ctx.byId["magic-mode-view"].hidden === false && ctx.byId["standard-ui-view"].hidden === true);
ctx.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("A1 revisar sin roster: vista estándar visible", ctx.byId["standard-ui-view"].hidden === false, `hidden=${ctx.byId["standard-ui-view"].hidden}`);
check("A1 revisar sin roster: tarjeta de resultado oculta (nada que revisar)", ctx.byId["resultCard"].hidden === true, `hidden=${ctx.byId["resultCard"].hidden}`);
// ¿Qué secciones de la vista estándar existen en el HTML? (la cara de pruebas)
const hero = /<section class="card hero"/.test(idx);
const pasteCard = /aria-label="Pegar roster"/.test(idx);
console.log(`INFO  secciones de pruebas en index.html: hero=${hero} pasteCard=${pasteCard}`);
check("A2 revisar sin roster: el botón Volver a Magic está visible", ctx.byId["btn-back-magic"].hidden === false);
ctx.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("A3 volver a Magic: estándar oculta otra vez", ctx.byId["standard-ui-view"].hidden === true);
check("A3 volver a Magic: Magic visible", ctx.byId["magic-mode-view"].hidden === false);

// ============ FASE B: ROSTER_DATA en modo revisión ============
const ctxB = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29b");
fireDomReady(ctxB);
await sleep(30);
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B1 ROSTER_DATA diciembre: 24 eventos", ctxB.byId["stat-events"].textContent === "24", ctxB.byId["stat-events"].textContent);
ctxB.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("B2 en revisión: 24 filas en la vista previa", ctxB.tbody.children.length === 24, `filas=${ctxB.tbody.children.length}`);
// Segundo ROSTER_DATA mientras se está revisando: ¿se actualiza la vista previa?
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ONE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B3 ROSTER_DATA nuevo en revisión: vista previa con 1 fila", ctxB.tbody.children.length === 1, `filas=${ctxB.tbody.children.length}`);
check("B3 ROSTER_DATA nuevo en revisión: stats 1/1", ctxB.byId["stat-events"].textContent === "1" && ctxB.byId["stat-flights"].textContent === "1", `${ctxB.byId["stat-events"].textContent}/${ctxB.byId["stat-flights"].textContent}`);
ctxB.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("B4 volver a Magic tras actualizar: Magic visible, stats 1/1", ctxB.byId["magic-mode-view"].hidden === false && ctxB.byId["stat-events"].textContent === "1");

// ============ FASE C: deselección en revisión → export Magic ============
const ctxC = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29c");
fireDomReady(ctxC);
await sleep(30);
ctxC.byId["magic-btn-manual"].dispatch("click");
ctxC.byId["magic-manual-input"].value = ONE;
ctxC.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("C1 manual 1 vuelo: export activado", ctxC.byId["magic-btn-export"].disabled === false);
ctxC.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("C2 en revisión: 1 fila", ctxC.tbody.children.length === 1, `filas=${ctxC.tbody.children.length}`);
// Desmarcar la única casilla de la vista previa
const row = ctxC.tbody.children[0];
const cbCell = row.children[0];
const cb = cbCell.children[0];
cb.checked = false;
cb.dispatch("change");
await sleep(30);
check("C3 deseleccionar en revisión: export Magic se desactiva", ctxC.byId["magic-btn-export"].disabled === true, `disabled=${ctxC.byId["magic-btn-export"].disabled}`);
ctxC.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("C4 export Magic con 0 incluidos: no comparte nada", ctxC.shareCalls.length === 0);
ctxC.byId["magic-btn-export"].dispatch("click");
await sleep(30);
check("C4 export Magic desactivado no comparte", ctxC.shareCalls.length === 0, `shares=${ctxC.shareCalls.length}`);

// ============ FASE D: cuadro manual de Magic ============
const ctxD = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29d");
fireDomReady(ctxD);
await sleep(30);
check("D1 el cuadro manual de Magic TIENE botón de pegar del portapapeles", !!ctxD.byId["magic-btn-manual-paste"], "existe magic-btn-manual-paste");
ctxD.setClipboard(ONE);
ctxD.byId["magic-btn-manual"].dispatch("click");
ctxD.byId["magic-btn-manual-paste"].dispatch("click");
await sleep(60);
check("D2 pegar del portapapeles en Magic: stats 1/1", ctxD.byId["stat-events"].textContent === "1" && ctxD.byId["stat-flights"].textContent === "1", `${ctxD.byId["stat-events"].textContent}/${ctxD.byId["stat-flights"].textContent}`);
check("D2 pegar del portapapeles en Magic: el cuadro se cierra", ctxD.byId["magic-manual-box"].hidden === true, `hidden=${ctxD.byId["magic-manual-box"].hidden}`);
check("D2 pegar del portapapeles en Magic: export activado", ctxD.byId["magic-btn-export"].disabled === false);
check("D3 el cuadro manual TIENE botón del marcador plan B", !!ctxD.byId["magic-btn-bookmarklet"], "existe magic-btn-bookmarklet");
ctxD.byId["magic-btn-bookmarklet"].dispatch("click");
await sleep(30);
check("D3 copiar el marcador plan B desde Magic: 1 llamada al portapapeles", ctxD.clipboardWrites.length === 1 && (ctxD.clipboardWrites[0] || "").startsWith("javascript:"), `writes=${ctxD.clipboardWrites.length}`);

// ============ FASE E: revisión sin la cara de pruebas ============
const SECTIONS = ["sec-hero", "sec-paste", "sec-howto", "sec-hours", "sec-privacy"];
const ctxE = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29e");
fireDomReady(ctxE);
await sleep(30);
ctxE.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("E1 revisar sin roster: aviso de revisión vacía visible", ctxE.byId["review-empty"].hidden === false, `hidden=${ctxE.byId["review-empty"].hidden}`);
check("E1 revisar sin roster: las 5 secciones de pruebas ocultas", SECTIONS.every((id) => ctxE.byId[id].hidden === true), SECTIONS.filter((id) => !ctxE.byId[id].hidden).join(",") || "todas ocultas");
ctxE.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("E2 volver a Magic: secciones restauradas", SECTIONS.every((id) => ctxE.byId[id].hidden === false), SECTIONS.filter((id) => ctxE.byId[id].hidden).join(",") || "todas visibles");
check("E2 volver a Magic: aviso de vacío oculto", ctxE.byId["review-empty"].hidden === true);
const ctxF = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c29f");
fireDomReady(ctxF);
await sleep(30);
ctxF.byId["magic-btn-manual"].dispatch("click");
ctxF.byId["magic-manual-input"].value = ONE;
ctxF.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
ctxF.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("E3 revisar con resultado: aviso de vacío oculto", ctxF.byId["review-empty"].hidden === true, `hidden=${ctxF.byId["review-empty"].hidden}`);
check("E3 revisar con resultado: secciones ocultas", SECTIONS.every((id) => ctxF.byId[id].hidden === true), SECTIONS.filter((id) => !ctxF.byId[id].hidden).join(",") || "todas ocultas");
check("E3 revisar con resultado: tarjeta de resultado visible", ctxF.byId["resultCard"].hidden === false, `hidden=${ctxF.byId["resultCard"].hidden}`);
check("E3 revisar con resultado: 1 fila en la vista previa", ctxF.tbody.children.length === 1, `filas=${ctxF.tbody.children.length}`);

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("Departing 08:15 DXB Arriving 12:50 BCN EK185") && idx.includes("EK185 DXB 08:15→12:50 BCN") && idx.includes("EK185 13-Dec-26 DXB-BCN 08:15 12:50"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F5 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 29 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 29 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
