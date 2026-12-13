// Ciclo 31 — interfaz: la vista Magic es la única al abrir (con o
// sin ?magic=true), ROSTER_DATA repetido no duplica ni re-avisa,
// los formatos nuevos del ciclo llegan bien a la tarjeta (Sign-on,
// Annual Leave, fecha detrás de cada pata), pegar sin
// navigator.clipboard no rompe, manual vacío pide pegar primero,
// ?roster= del Atajo de iOS, revisión y vuelta a Magic, desmarcar
// un vuelo y exportar con el vuelo desmarcado (el .ics trae 23).
// Harness DOM mínimo copiado de la suite del ciclo 30.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c31u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}
const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


// ============ A: la vista Magic es la única al abrir ============
const ctxA = setupStubs({ search: "", embedded: false });
await loadUI(ctxA, "a");
check("A1 abrir sin ?magic: se ve la vista Magic", ctxA.byId["magic-mode-view"].hidden === false, `hidden=${ctxA.byId["magic-mode-view"].hidden}`);
check("A2 abrir sin ?magic: la vista estándar está oculta", ctxA.byId["standard-ui-view"].hidden === true, `hidden=${ctxA.byId["standard-ui-view"].hidden}`);
check("A3 abrir sin ?magic: se ve el cómo funciona (no el pegado)", ctxA.byId["magic-howto"].hidden === false, `hidden=${ctxA.byId["magic-howto"].hidden}`);

// ============ B: ROSTER_DATA repetido no duplica ============
const ctxB = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxB, "b");
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
const ready1 = ctxB.posted.filter((p) => p.msg?.type === "ROSTERCAL_MAGIC_READY").length;
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
const ready2 = ctxB.posted.filter((p) => p.msg?.type === "ROSTERCAL_MAGIC_READY").length;
check("B1 ROSTER_DATA repetido: stats siguen en 24 eventos", ctxB.byId["stat-events"].textContent === "24", ctxB.byId["stat-events"].textContent);
check("B2 ROSTER_DATA repetido: MAGIC_READY se avisa una sola vez", ready1 === 1 && ready2 === 1, `antes=${ready1} después=${ready2}`);

// ============ C: formatos nuevos del ciclo en la tarjeta ============
const ctxC = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxC, "c");
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 Sign-on 06:45 DXB 08:15 BCN 12:50\nAnnual Leave 06-11 Dec 2026" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C1 Sign-on + Annual Leave: 1 vuelo, 6 libres, 7 eventos", ctxC.byId["stat-flights"].textContent === "1" && ctxC.byId["stat-off"].textContent === "6" && ctxC.byId["stat-events"].textContent === "7", `fl=${ctxC.byId["stat-flights"].textContent} off=${ctxC.byId["stat-off"].textContent} ev=${ctxC.byId["stat-events"].textContent}`);
check("C2 Sign-on + Annual Leave: título Diciembre 2026", ctxC.byId["magic-month-title"].textContent === "Diciembre 2026", ctxC.byId["magic-month-title"].textContent);
const ctxC2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxC2, "c2");
ctxC2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "EK185 DXB 08:15 BCN 12:50 13-Dec-26\nEK186 BCN 15:30 DXB 01:00 14-Dec-26" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C3 fecha detrás de cada pata: 2 vuelos y 1 escala", ctxC2.byId["stat-flights"].textContent === "2" && ctxC2.byId["stat-layovers"].textContent === "1" && ctxC2.byId["stat-events"].textContent === "3", `fl=${ctxC2.byId["stat-flights"].textContent} lay=${ctxC2.byId["stat-layovers"].textContent} ev=${ctxC2.byId["stat-events"].textContent}`);

// ============ D: pegar sin navigator.clipboard ============
const ctxD = setupStubs({ search: "", embedded: false, noClipboard: true });
await loadUI(ctxD, "d");
ctxD.byId["magic-btn-manual"].dispatch("click");
await sleep(20);
let dThrew = false;
try {
  ctxD.byId["magic-btn-manual-paste"].dispatch("click");
  await sleep(60);
} catch { dThrew = true; }
check("D1 sin navigator.clipboard: no rompe y avisa", !dThrew && (ctxD.byId["toast"].textContent || "").includes("portapapeles"), `toast=${ctxD.byId["toast"].textContent}`);
check("D2 sin navigator.clipboard: el cuadro sigue abierto", ctxD.byId["magic-manual-box"].hidden === false, `hidden=${ctxD.byId["magic-manual-box"].hidden}`);

// ============ E: manual-go vacío ============
const ctxE = setupStubs({ search: "", embedded: false });
await loadUI(ctxE, "e");
ctxE.byId["magic-btn-manual"].dispatch("click");
ctxE.byId["magic-manual-input"].value = "   ";
ctxE.byId["magic-btn-manual-go"].dispatch("click");
await sleep(30);
check("E1 manual vacío: subtítulo pide pegar primero", (ctxE.byId["magic-subtitle"].textContent || "").includes("Pega primero"), ctxE.byId["magic-subtitle"].textContent);
check("E2 manual vacío: export sigue desactivado", ctxE.byId["magic-btn-export"].disabled === true);

// ============ F: ?roster= del Atajo de iOS ============
const ctxF = setupStubs({ search: "?roster=" + encodeURIComponent("13-Dec-26 EK185 DXB 08:15 BCN 12:50"), embedded: false });
await loadUI(ctxF, "f");
await sleep(500);
check("F1 ?roster=: 1 vuelo y 1 evento sin tocar nada", ctxF.byId["stat-flights"].textContent === "1" && ctxF.byId["stat-events"].textContent === "1", `fl=${ctxF.byId["stat-flights"].textContent} ev=${ctxF.byId["stat-events"].textContent}`);

// ============ G: revisión y vuelta a Magic ============
const ctxG = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxG, "g");
ctxG.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxG.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("G1 en revisión: Magic oculta y estándar visible", ctxG.byId["magic-mode-view"].hidden === true && ctxG.byId["standard-ui-view"].hidden === false, `magic=${ctxG.byId["magic-mode-view"].hidden} std=${ctxG.byId["standard-ui-view"].hidden}`);
ctxG.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("G2 vuelta a Magic: Magic visible y estándar oculta", ctxG.byId["magic-mode-view"].hidden === false && ctxG.byId["standard-ui-view"].hidden === true, `magic=${ctxG.byId["magic-mode-view"].hidden} std=${ctxG.byId["standard-ui-view"].hidden}`);
check("G3 vuelta a Magic: las stats siguen en 24 eventos", ctxG.byId["stat-events"].textContent === "24", ctxG.byId["stat-events"].textContent);

// ============ H: desmarcar un vuelo y exportar ============
const ctxH = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxH, "h");
ctxH.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxH.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const flRow = [...ctxH.tbody.children].find((r) => (rowSummary(r) || "").includes("EK185"));
check("H0 hay fila de vuelo EK185 en la vista previa", !!flRow, `filas=${ctxH.tbody.children.length}`);
if (flRow) {
  const cb = rowCheck(flRow);
  cb.checked = false;
  cb.dispatch("change");
  await sleep(30);
  check("H1 desmarcar 1 vuelo: vuelos 6→5, eventos 24→23", ctxH.byId["stat-flights"].textContent === "5" && ctxH.byId["stat-events"].textContent === "23", `fl=${ctxH.byId["stat-flights"].textContent} ev=${ctxH.byId["stat-events"].textContent}`);
  ctxH.byId["btn-back-magic"].dispatch("click");
  await sleep(30);
  ctxH.byId["magic-btn-export"].dispatch("click");
  await sleep(60);
  const f = ctxH.shareCalls[0]?.files?.[0];
  const txt = f ? await f.text() : "";
  const n = (txt.match(/BEGIN:VEVENT/g) || []).length;
  check("H2 export con 1 vuelo desmarcado: el .ics trae 23 eventos", n === 23, `VEVENT=${n}`);
}

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 Report 06:45 DXB 08:15 BCN 12:50") && idx.includes("EK185 DXB 08:15 BCN 12:50 13-Dec-26") && idx.includes("December 13 2026 08:15 EK185 DXB BCN 12:50") && idx.includes("DXB T3 08:15") && idx.includes("Annual Leave 06-11 Dec 2026") && idx.includes("Ground Duties 08:00-16:00"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F5 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 31 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 31 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
