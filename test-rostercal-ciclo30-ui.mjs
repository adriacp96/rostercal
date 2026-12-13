// Ciclo 30 — interfaz: al desmarcar eventos en Revisar eventos las
// estadísticas de la tarjeta Magic también se ponen a cero (antes solo
// se apagaba el botón y la tarjeta seguía diciendo "24 eventos"); Escape
// en revisión postea CLOSE como en la v2; solo cancelados y solo sin
// interpretar dejan la tarjeta a cero con aviso; deseleccionar una escala
// baja layovers y eventos sin tocar los vuelos; Ninguno/Todos; portapapeles
// vacío y denegado dejan el cuadro abierto; nombre de archivo de enero
// 2027; sin Web Share cae a descarga; copiar sin resultado no escribe;
// interruptor de layovers y campo de mes. Harness DOM mínimo copiado de
// la suite del ciclo 29.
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

function setupStubs({ search, embedded, clipboardError = false, shareOff = false } = {}) {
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c30${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}
const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];

// ============ A: stats de diciembre 2026 ============
const ctxA = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxA, "a");
ctxA.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
console.log(`INFO  diciembre: vuelos=${ctxA.byId["stat-flights"].textContent} horas=${ctxA.byId["stat-hours"].textContent} layovers=${ctxA.byId["stat-layovers"].textContent} turnarounds=${ctxA.byId["stat-turnarounds"].textContent} libres=${ctxA.byId["stat-off"].textContent} eventos=${ctxA.byId["stat-events"].textContent}`);
check("A1 diciembre: 6 vuelos, 75h, 24 eventos", ctxA.byId["stat-flights"].textContent === "6" && ctxA.byId["stat-hours"].textContent === "75h" && ctxA.byId["stat-events"].textContent === "24");

// ============ B: Escape en revisión ============
ctxA.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const postedBefore = ctxA.posted.length;
ctxA.windowStub.dispatch("keydown", { key: "Escape" });
await sleep(30);
const closes = ctxA.posted.slice(postedBefore).filter((p) => p.msg?.type === "ROSTERCAL_CLOSE").length;
console.log(`INFO  Escape en revisión: CLOSE posteados=${closes}, estándar sigue visible=${ctxA.byId["standard-ui-view"].hidden === false}`);
check("B1 Escape en revisión postea CLOSE (como la v2)", closes === 1);

// ============ C: solo vuelos cancelados ============
const ctxC = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxC, "c");
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: CANCELLED_ONLY }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C1 solo cancelado: stats 0 y export desactivado", ctxC.byId["stat-events"].textContent === "0" && ctxC.byId["magic-btn-export"].disabled === true, `eventos=${ctxC.byId["stat-events"].textContent} disabled=${ctxC.byId["magic-btn-export"].disabled}`);
check("C2 solo cancelado: subtítulo avisa que no hay eventos", (ctxC.byId["magic-subtitle"].textContent || "").includes("No se detectó"), ctxC.byId["magic-subtitle"].textContent);
ctxC.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("C3 solo cancelado: en revisión se ve la caja de cancelados", (ctxC.byId["warnings"].innerHTML || "").includes("cancelados"), "");

// ============ D: deseleccionar solo una escala ============
const ctxD = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxD, "d");
ctxD.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxD.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const layRow = [...ctxD.tbody.children].find((r) => rowSummary(r).includes("Layover"));
check("D0 hay fila de escala en la vista previa", !!layRow, `filas=${ctxD.tbody.children.length}`);
if (layRow) {
  const cb = rowCheck(layRow);
  cb.checked = false;
  cb.dispatch("change");
  await sleep(30);
  check("D1 desmarcar 1 escala: layovers 2→1, eventos 24→23, vuelos 6", ctxD.byId["stat-layovers"].textContent === "1" && ctxD.byId["stat-events"].textContent === "23" && ctxD.byId["stat-flights"].textContent === "6", `lay=${ctxD.byId["stat-layovers"].textContent} ev=${ctxD.byId["stat-events"].textContent} fl=${ctxD.byId["stat-flights"].textContent}`);
  check("D2 desmarcar 1 escala: export sigue activado", ctxD.byId["magic-btn-export"].disabled === false);
  cb.checked = true;
  cb.dispatch("change");
  await sleep(30);
  check("D3 remarcar la escala: vuelve a 24 eventos", ctxD.byId["stat-events"].textContent === "24", ctxD.byId["stat-events"].textContent);
}

// ============ E: seleccionar ninguno / todos ============
const ctxE = setupStubs({ search: "", embedded: false });
await loadUI(ctxE, "e");
ctxE.byId["magic-btn-manual"].dispatch("click");
ctxE.byId["magic-manual-input"].value = ONE;
ctxE.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
ctxE.byId["magic-btn-review"].dispatch("click");
await sleep(30);
ctxE.byId["btn-select-none"].dispatch("click");
await sleep(30);
check("E1 Ninguno: export desactivado y stats 0", ctxE.byId["magic-btn-export"].disabled === true && ctxE.byId["stat-events"].textContent === "0", `disabled=${ctxE.byId["magic-btn-export"].disabled} ev=${ctxE.byId["stat-events"].textContent}`);
ctxE.byId["btn-select-all"].dispatch("click");
await sleep(30);
check("E2 Todos: export activado y stats 1", ctxE.byId["magic-btn-export"].disabled === false && ctxE.byId["stat-events"].textContent === "1", `disabled=${ctxE.byId["magic-btn-export"].disabled} ev=${ctxE.byId["stat-events"].textContent}`);

// ============ F: portapapeles vacío y con error ============
const ctxF = setupStubs({ search: "", embedded: false });
await loadUI(ctxF, "f");
ctxF.byId["magic-btn-manual"].dispatch("click");
ctxF.setClipboard("");
ctxF.byId["magic-btn-manual-paste"].dispatch("click");
await sleep(60);
check("F1 portapapeles vacío: aviso y el cuadro sigue abierto", (ctxF.byId["toast"].textContent || "").includes("vacío") && ctxF.byId["magic-manual-box"].hidden === false, `toast=${ctxF.byId["toast"].textContent} hidden=${ctxF.byId["magic-manual-box"].hidden}`);
const ctxF2 = setupStubs({ search: "", embedded: false, clipboardError: true });
await loadUI(ctxF2, "f2");
ctxF2.byId["magic-btn-manual"].dispatch("click");
ctxF2.byId["magic-btn-manual-paste"].dispatch("click");
await sleep(60);
check("F2 portapapeles denegado: aviso y el cuadro sigue abierto", (ctxF2.byId["toast"].textContent || "").includes("no dejó leer") && ctxF2.byId["magic-manual-box"].hidden === false, `toast=${ctxF2.byId["toast"].textContent} hidden=${ctxF2.byId["magic-manual-box"].hidden}`);

// ============ G: nombre de archivo de enero 2027 ============
const ctxG = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxG, "g");
ctxG.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: JAN }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("G1 enero 2027: título del mes Enero 2027", ctxG.byId["magic-month-title"].textContent === "Enero 2027", ctxG.byId["magic-month-title"].textContent);
ctxG.byId["magic-btn-export"].dispatch("click");
await sleep(60);
const gName = ctxG.shareCalls[0]?.files?.[0]?.name || "";
check("G2 enero 2027: el archivo se llama Emirates-Roster-2027-01.ics", gName === "Emirates-Roster-2027-01.ics", gName);

// ============ H: sin Web Share → descarga ============
const ctxH = setupStubs({ search: "", embedded: false, shareOff: true });
await loadUI(ctxH, "h");
ctxH.byId["magic-btn-manual"].dispatch("click");
ctxH.byId["magic-manual-input"].value = ONE;
ctxH.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
ctxH.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("H1 sin Web Share: no se comparte nada", ctxH.shareCalls.length === 0, `shares=${ctxH.shareCalls.length}`);
check("H2 sin Web Share: cae a descarga con aviso", (ctxH.byId["toast"].textContent || "").includes("descargado"), ctxH.byId["toast"].textContent);

// ============ I: copiar .ics sin resultado ============
const ctxI = setupStubs({ search: "", embedded: false });
await loadUI(ctxI, "i");
ctxI.byId["btn-copy-ics"].dispatch("click");
await sleep(30);
check("I1 copiar sin resultado: no escribe nada y avisa", ctxI.clipboardWrites.length === 0 && (ctxI.byId["toast"].textContent || "").includes("Genera primero"), `writes=${ctxI.clipboardWrites.length} toast=${ctxI.byId["toast"].textContent}`);

// ============ J: solo sin interpretar ============
const ctxJ = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxJ, "j");
ctxJ.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK999 XXX 08:15 YYY 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("J1 solo sin interpretar: stats 0 y export desactivado", ctxJ.byId["stat-events"].textContent === "0" && ctxJ.byId["magic-btn-export"].disabled === true, `ev=${ctxJ.byId["stat-events"].textContent}`);
ctxJ.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("J2 solo sin interpretar: en revisión se ve el aviso", (ctxJ.byId["warnings"].innerHTML || "").includes("Sin interpretar"), "");

// ============ K: interruptor de layovers apagado ============
const ctxK = setupStubs({ search: "", embedded: false });
await loadUI(ctxK, "k");
ctxK.byId["opt-layover"].checked = false;
ctxK.byId["magic-btn-manual"].dispatch("click");
ctxK.byId["magic-manual-input"].value = ROSTER;
ctxK.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("K1 layovers apagados: 22 eventos y 0 escalas", ctxK.byId["stat-events"].textContent === "22" && ctxK.byId["stat-layovers"].textContent === "0", `ev=${ctxK.byId["stat-events"].textContent} lay=${ctxK.byId["stat-layovers"].textContent}`);

// ============ L: campo de mes con formato antiguo ============
const ctxL = setupStubs({ search: "", embedded: false });
await loadUI(ctxL, "l");
ctxL.byId["month"].value = "2027-01";
ctxL.byId["magic-btn-manual"].dispatch("click");
ctxL.byId["magic-manual-input"].value = "01 Mon EK185 DXB 08:15 BCN 12:50";
ctxL.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
ctxL.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const lDate = ctxL.tbody.children[0]?.children[1]?.textContent || "";
check("L1 mes 2027-01 + '01 Mon': el vuelo cae el 2027-01-01", lDate === "2027-01-01", lDate);


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 A6-EQK DXB 08:15 BCN 12:50") && idx.includes("Meal: Lunch 13:00") && idx.includes("13-Dec-26 EK185 DXB-BCN 08:15 12:50"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F5 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 30 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 30 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
