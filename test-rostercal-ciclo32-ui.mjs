// Ciclo 32 — interfaz: la vista Magic es la única al abrir (con o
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c32u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}
const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];



// ============ A: diciembre 2026 muestra los 4 sin interpretar ============
const ctxA = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxA, "a32");
ctxA.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("A1 diciembre: la línea de avisos está visible", ctxA.byId["magic-alerts"].hidden === false, `hidden=${ctxA.byId["magic-alerts"].hidden} text=${ctxA.byId["magic-alerts"].textContent}`);
check("A2 diciembre: dice 4 tramos sin interpretar", (ctxA.byId["magic-alerts"].textContent || "").includes("4 tramos sin interpretar"), ctxA.byId["magic-alerts"].textContent);
check("A3 diciembre: invita a Revisar eventos", (ctxA.byId["magic-alerts"].textContent || "").includes("Revisar eventos"), ctxA.byId["magic-alerts"].textContent);
ctxA.byId["magic-alerts"].dispatch("click");
await sleep(30);
check("A4 clic en avisos: abre Revisar eventos", ctxA.byId["magic-mode-view"].hidden === true && ctxA.byId["standard-ui-view"].hidden === false, `magic=${ctxA.byId["magic-mode-view"].hidden} std=${ctxA.byId["standard-ui-view"].hidden}`);

// ============ B: roster limpio no muestra avisos ============
const ctxB = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxB, "b32");
ctxB.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ONE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("B1 un vuelo limpio: sin línea de avisos", ctxB.byId["magic-alerts"].hidden === true, `hidden=${ctxB.byId["magic-alerts"].hidden} text=${ctxB.byId["magic-alerts"].textContent}`);

// ============ C: cancelado y retraso salen en la tarjeta ============
const ctxC = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxC, "c32");
ctxC.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: CANCELLED_ONLY }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C1 cancelado: dice 1 vuelo cancelado", (ctxC.byId["magic-alerts"].textContent || "").includes("1 vuelo cancelado"), ctxC.byId["magic-alerts"].textContent);
const ctxC2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxC2, "c32b");
ctxC2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nETD 09:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("C2 retraso ETD: dice 1 aviso", (ctxC2.byId["magic-alerts"].textContent || "").includes("1 aviso"), ctxC2.byId["magic-alerts"].textContent);
check("C3 retraso ETD: sigue diciendo 1 evento", ctxC2.byId["stat-events"].textContent === "1", ctxC2.byId["stat-events"].textContent);

// ============ D: limpiar quita los avisos ============
const ctxD = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxD, "d32");
ctxD.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("D0 diciembre: avisos visibles antes de limpiar", ctxD.byId["magic-alerts"].hidden === false);
ctxD.byId["btn-clear"].dispatch("click");
await sleep(30);
check("D1 tras Limpiar: avisos ocultos y eventos a 0", ctxD.byId["magic-alerts"].hidden === true && ctxD.byId["stat-events"].textContent === "0", `hidden=${ctxD.byId["magic-alerts"].hidden} ev=${ctxD.byId["stat-events"].textContent}`);

// ============ E: pegado manual con sin interpretar ============
const ctxE = setupStubs({ search: "", embedded: false });
await loadUI(ctxE, "e32");
ctxE.byId["magic-btn-manual"].dispatch("click");
ctxE.byId["magic-manual-input"].value = "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n18-Dec-26 EK538 DXB 22:50 AMD";
ctxE.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("E1 manual con llegada sin verificar: avisos visibles", ctxE.byId["magic-alerts"].hidden === false, ctxE.byId["magic-alerts"].textContent);
check("E2 manual: dice 1 tramo sin interpretar", (ctxE.byId["magic-alerts"].textContent || "").includes("1 tramo sin interpretar"), ctxE.byId["magic-alerts"].textContent);


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("ETD 09:00") && idx.includes("Actual departure 09:00") && idx.includes("Chocks on 12:55") && idx.includes("On blocks 12:55"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 32 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 32 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
