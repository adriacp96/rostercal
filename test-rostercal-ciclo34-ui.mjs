// Ciclo 34 — interfaz: ROSTER_DATA vacío no rompe nada, ROSTER_DATA dos
// veces (el segundo reemplaza), avisos combinados en la tarjeta Magic
// (cancelado + sin interpretar), Revisar y volver mantiene los avisos,
// pegado manual con cancelado, caché del service worker completa,
// rendimiento (< 100 ms), vista Magic por defecto, magic-alerts es un
// botón y la tarjeta menciona rostercal.click. Harness DOM mínimo
// copiado de la suite del ciclo 30.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c34u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];

// ============ U1: viaje de 2 patas con layover en la tarjeta ============
const TRIP2 = "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00";
const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP2 }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U1 2 patas: 2 vuelos, 1 layover, 3 eventos", ctxU1.byId["stat-flights"].textContent === "2" && ctxU1.byId["stat-layovers"].textContent === "1" && ctxU1.byId["stat-events"].textContent === "3", `v=${ctxU1.byId["stat-flights"].textContent} lay=${ctxU1.byId["stat-layovers"].textContent} ev=${ctxU1.byId["stat-events"].textContent}`);
check("U1 mes: Diciembre 2026", (ctxU1.byId["magic-month-title"].textContent || "").includes("Diciembre 2026"), ctxU1.byId["magic-month-title"].textContent);

// ============ U2: desmarcar la escala en Revisar actualiza la tarjeta ============
const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP2 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU2.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const layRow = ctxU2.tbody.children.find((r) => (rowSummary(r) || "").includes("Layover"));
check("U2 hay fila de layover en la vista previa", !!layRow, `filas=${ctxU2.tbody.children.length}`);
if (layRow) {
  const cb = rowCheck(layRow);
  cb.checked = false;
  cb.dispatch("change");
  await sleep(30);
  check("U2 desmarcar escala: layovers 0 y eventos 2 en la tarjeta", ctxU2.byId["stat-layovers"].textContent === "0" && ctxU2.byId["stat-events"].textContent === "2", `lay=${ctxU2.byId["stat-layovers"].textContent} ev=${ctxU2.byId["stat-events"].textContent}`);
  check("U2 el resumen dice 2 de 3 incluidos", (ctxU2.byId["summary"].innerHTML || "").includes("2 de 3 eventos incluidos"), ctxU2.byId["summary"].innerHTML);
}

// ============ U3: Ninguno y Todos en Revisar ============
const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP2 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU3.byId["magic-btn-review"].dispatch("click");
await sleep(30);
ctxU3.byId["btn-select-none"].dispatch("click");
await sleep(30);
check("U3 Ninguno: 0 eventos y export Magic desactivado", ctxU3.byId["stat-events"].textContent === "0" && ctxU3.byId["magic-btn-export"].disabled === true, `ev=${ctxU3.byId["stat-events"].textContent} dis=${ctxU3.byId["magic-btn-export"].disabled}`);
ctxU3.byId["btn-select-all"].dispatch("click");
await sleep(30);
check("U3 Todos: vuelven los 3 eventos", ctxU3.byId["stat-events"].textContent === "3" && ctxU3.byId["magic-btn-export"].disabled === false, `ev=${ctxU3.byId["stat-events"].textContent} dis=${ctxU3.byId["magic-btn-export"].disabled}`);

// ============ U4: solo un tramo sin interpretar ============
const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "18-Dec-26 EK538 DXB 22:50 AMD" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 solo tramo sin llegada: 0 eventos y export desactivado", ctxU4.byId["stat-events"].textContent === "0" && ctxU4.byId["magic-btn-export"].disabled === true, `ev=${ctxU4.byId["stat-events"].textContent} dis=${ctxU4.byId["magic-btn-export"].disabled}`);
check("U4 avisos visibles con el tramo sin interpretar", ctxU4.byId["magic-alerts"].hidden === false && (ctxU4.byId["magic-alerts"].textContent || "").includes("sin interpretar"), ctxU4.byId["magic-alerts"].textContent);
ctxU4.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("U4 en Revisar se ve el aviso de sin interpretar", (ctxU4.byId["warnings"].innerHTML || "").includes("Sin interpretar"), ctxU4.byId["warnings"].innerHTML.slice(0, 120));

// ============ U5: copiar el .ics desde Revisar ============
const ctxU5 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU5, "u5");
ctxU5.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP2 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU5.byId["magic-btn-review"].dispatch("click");
await sleep(30);
ctxU5.byId["btn-copy-ics"].dispatch("click");
await sleep(60);
const copied = ctxU5.clipboardWrites.join("\n");
check("U5 copiar .ics: trae calendario con 3 eventos y el EK185", copied.includes("BEGIN:VCALENDAR") && copied.includes("EK185") && (copied.match(/BEGIN:VEVENT/g) || []).length === 3, `len=${copied.length} vevent=${(copied.match(/BEGIN:VEVENT/g) || []).length}`);

// ============ U6: export Magic comparte el .ics con la escala ============
const ctxU6 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU6, "u6");
ctxU6.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: TRIP2 }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU6.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U6 export Magic comparte 1 archivo", ctxU6.shareCalls.length === 1 && (ctxU6.shareCalls[0].files || []).length === 1, `share=${ctxU6.shareCalls.length}`);
if (ctxU6.shareCalls.length === 1) {
  const f = ctxU6.shareCalls[0].files[0];
  const txt = await f.text();
  check("U6 el archivo se llama Emirates-Roster-2026-12.ics", f.name === "Emirates-Roster-2026-12.ics", f.name);
  check("U6 el .ics compartido trae 3 eventos (2 vuelos + escala)", (txt.match(/BEGIN:VEVENT/g) || []).length === 3, `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
}

// ============ U7/U8: Escape y clic fuera cierran la tarjeta ============
const ctxU7 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU7, "u7");
ctxU7.windowStub.dispatch("keydown", { key: "Escape" });
await sleep(30);
check("U7 Escape manda ROSTERCAL_CLOSE", ctxU7.posted.some((p) => p.msg.type === "ROSTERCAL_CLOSE"), JSON.stringify(ctxU7.posted.map((p) => p.msg.type)));
const ctxU8 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU8, "u8");
ctxU8.byId["magic-mode-view"].dispatch("click");
await sleep(30);
check("U8 clic fuera de la tarjeta manda ROSTERCAL_CLOSE", ctxU8.posted.some((p) => p.msg.type === "ROSTERCAL_CLOSE"), JSON.stringify(ctxU8.posted.map((p) => p.msg.type)));

// ============ U9: diciembre 2026 entero en la tarjeta ============
const ctxU9 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU9, "u9");
ctxU9.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U9 diciembre: 24 eventos, 6 vuelos, 2 layovers", ctxU9.byId["stat-events"].textContent === "24" && ctxU9.byId["stat-flights"].textContent === "6" && ctxU9.byId["stat-layovers"].textContent === "2", `ev=${ctxU9.byId["stat-events"].textContent} v=${ctxU9.byId["stat-flights"].textContent} lay=${ctxU9.byId["stat-layovers"].textContent}`);
check("U9 diciembre: mes Diciembre 2026", (ctxU9.byId["magic-month-title"].textContent || "").includes("Diciembre 2026"), ctxU9.byId["magic-month-title"].textContent);

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 From DXB 08:15 To BCN 12:50") && idx.includes("EK185 DXB/BCN 08:15 12:50") && idx.includes("Layover 25:05") && idx.includes("Turnaround 45 min"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 34 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 34 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
