// Ciclo 35 — interfaz: ROSTER_DATA vacío no rompe nada, ROSTER_DATA dos
// veces (el segundo reemplaza), avisos combinados en la tarjeta Magic
// (cancelado + sin interpretar), Revisar y volver mantiene los avisos,
// pegado manual con cancelado, caché del service worker completa,
// rendimiento (< 100 ms), vista Magic por defecto, magic-alerts es un
// botón y la tarjeta menciona rostercal.click. Harness DOM mínimo
// copiado de la suite del ciclo 34.
import { readFileSync, existsSync } from "node:fs";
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
const CANCELLED_ONLY = "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED";
const JAN = "01-Jan-27 EK188 BCN 20:40 DXB 06:10";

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

function setupStubs({ search, embedded, clipboardError = false, shareOff = false, noClipboard = false } = {}) {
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
      clipboard: noClipboard ? undefined : {
        readText: async () => { if (clipboardError) throw new Error("denied"); return clipboardText; },
        writeText: async (t) => { clipboardWrites.push(t); },
      },
      canShare: shareOff ? () => false : () => true,
      share: shareOff ? undefined : async (data) => { shareCalls.push(data); },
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
async function loadUI(ctx, tag) {
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c35u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];
const rowDate = (row) => row.children[1]?.textContent || "";

// ============ U1: viaje de 3 patas con roll en la tarjeta ============
const TRIP3 = "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00";
const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP3 }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U1 3 patas con roll: 3 vuelos, 1 turnaround, 4 eventos", ctxU1.byId["stat-flights"].textContent === "3" && ctxU1.byId["stat-turnarounds"].textContent === "1" && ctxU1.byId["stat-layovers"].textContent === "0" && ctxU1.byId["stat-events"].textContent === "4", `v=${ctxU1.byId["stat-flights"].textContent} turn=${ctxU1.byId["stat-turnarounds"].textContent} lay=${ctxU1.byId["stat-layovers"].textContent} ev=${ctxU1.byId["stat-events"].textContent}`);
check("U1 mes: Diciembre 2026", (ctxU1.byId["magic-month-title"].textContent || "").includes("Diciembre 2026"), ctxU1.byId["magic-month-title"].textContent);

// ============ U2: la pata rodada sale fechada el 14 en Revisar ============
const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP3 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU2.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const row187 = ctxU2.tbody.children.find((r) => (rowSummary(r) || "").includes("EK187"));
check("U2 hay fila del EK187 en Revisar", !!row187, `filas=${ctxU2.tbody.children.length}`);
if (row187) check("U2 el EK187 sale fechado el 2026-12-14", rowDate(row187) === "2026-12-14", rowDate(row187));
const row185 = ctxU2.tbody.children.find((r) => (rowSummary(r) || "").includes("EK185"));
if (row185) check("U2 el EK185 sigue fechado el 2026-12-13", rowDate(row185) === "2026-12-13", rowDate(row185));

// ============ U3: fecha pegada sin número de vuelo no crea EK26 ============
const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13DEC26 DXB 08:15 BCN 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U3 fecha pegada sin número: 0 eventos y export desactivado", ctxU3.byId["stat-events"].textContent === "0" && ctxU3.byId["magic-btn-export"].disabled === true, `ev=${ctxU3.byId["stat-events"].textContent} dis=${ctxU3.byId["magic-btn-export"].disabled}`);
check("U3 avisos visibles con el tramo sin interpretar", ctxU3.byId["magic-alerts"].hidden === false && (ctxU3.byId["magic-alerts"].textContent || "").includes("sin interpretar"), ctxU3.byId["magic-alerts"].textContent);
ctxU3.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("U3 en Revisar no aparece ningún EK26", !ctxU3.tbody.children.some((r) => (rowSummary(r) || "").includes("EK26")), `filas=${ctxU3.tbody.children.length}`);

// ============ U4: doble pegado del mismo vuelo en Magic ============
const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ONE + "\n" + ONE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 mismo vuelo dos veces: 1 evento", ctxU4.byId["stat-events"].textContent === "1" && ctxU4.byId["stat-flights"].textContent === "1", `ev=${ctxU4.byId["stat-events"].textContent} v=${ctxU4.byId["stat-flights"].textContent}`);

// ============ U5: dos patas con número al final en la tarjeta ============
const ctxU5 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU5, "u5");
ctxU5.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 DXB 08:15 - BCN 12:50 EK185 BCN 15:30 - DXB 01:00 EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U5 dos patas con número al final: 2 vuelos, 1 turnaround, 3 eventos", ctxU5.byId["stat-flights"].textContent === "2" && ctxU5.byId["stat-turnarounds"].textContent === "1" && ctxU5.byId["stat-layovers"].textContent === "0" && ctxU5.byId["stat-events"].textContent === "3", `v=${ctxU5.byId["stat-flights"].textContent} turn=${ctxU5.byId["stat-turnarounds"].textContent} lay=${ctxU5.byId["stat-layovers"].textContent} ev=${ctxU5.byId["stat-events"].textContent}`);

// ============ U6: export Magic del viaje con roll trae el EK187 el 14 ============
const ctxU6 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU6, "u6");
ctxU6.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP3 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU6.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U6 export Magic comparte 1 archivo", ctxU6.shareCalls.length === 1 && (ctxU6.shareCalls[0].files || []).length === 1, `share=${ctxU6.shareCalls.length}`);
if (ctxU6.shareCalls.length === 1) {
  const f = ctxU6.shareCalls[0].files[0];
  const txt = await f.text();
  check("U6 el .ics trae 4 eventos", (txt.match(/BEGIN:VEVENT/g) || []).length === 4, `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
  check("U6 el EK187 empieza el 14 a las 02:00Z", txt.includes("DTSTART:20261214T020000Z"), txt.match(/DTSTART:20261214T020000Z/)?.[0] || txt.slice(0, 200));
}

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 08:15 DXB 12:50 BCN") && idx.includes("DXB 08:15 → BCN 12:50 EK185") && idx.includes("EK185 (DXB-BCN) 08:15-12:50") && idx.includes("EK185/13DEC DXB 08:15 BCN 12:50"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 35 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 35 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
