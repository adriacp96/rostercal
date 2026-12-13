// Ciclo 38 — interfaz: forma E ("15:30 BCN 01:00 DXB") en la tarjeta
// con tira ámbar y sin vuelo falso BCN→BCN; ida y vuelta sin separador y
// ruta con guion con segunda pata (2 vuelos, 3 eventos); fecha ordinal;
// SBY con base; export Magic con 3 eventos; prosa con ciudades que avisa;
// desmarcar el EK186 deja 1 vuelo y 2 eventos (el turnaround se queda,
// como fijan los ciclos 4, 7 y 31). Harness DOM mínimo copiado de la suite
// del ciclo 37.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c39u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


const rowDate = (row) => row.children[1]?.textContent || "";


// Ciclo 39 — interfaz: segunda pata con número al final en la tarjeta
// (2 vuelos, 3 eventos, sin tira); forma E desde otro aeropuerto con
// tira ámbar y sin vuelo falso a JFK; forma E + número cancelado; forma
// B + número; export Magic con 3 eventos y EK186; desmarcar el EK186
// deja 1 vuelo y 2 eventos (el turnaround se queda); segundo ROSTER_DATA
// reemplaza al primero. Harness DOM mínimo copiado de la suite del
// ciclo 38.

// U1: forma E + número en la tarjeta: 2 vuelos, 3 eventos, sin tira
const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U1 forma E + número: 2 vuelos, 3 eventos, sin tira", ctxU1.byId["stat-flights"].textContent === "2" && ctxU1.byId["stat-events"].textContent === "3" && ctxU1.byId["magic-alerts"].hidden === true, `v=${ctxU1.byId["stat-flights"].textContent} ev=${ctxU1.byId["stat-events"].textContent} hidden=${ctxU1.byId["magic-alerts"].hidden}`);

// U2: forma E desde otro aeropuerto: 1 vuelo, 1 evento, tira ámbar, sin vuelo falso
const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK 01:00 DXB" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U2 forma E desde JFK: 1 vuelo, 1 evento, tira ámbar", ctxU2.byId["stat-flights"].textContent === "1" && ctxU2.byId["stat-events"].textContent === "1" && ctxU2.byId["magic-alerts"].hidden === false, `v=${ctxU2.byId["stat-flights"].textContent} ev=${ctxU2.byId["stat-events"].textContent} hidden=${ctxU2.byId["magic-alerts"].hidden}`);
ctxU2.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("U2 en Revisar no hay vuelo a JFK", !ctxU2.tbody.children.some((r) => (rowSummary(r) || "").includes("JFK")), `filas=${ctxU2.tbody.children.length}`);

// U3: forma E + número cancelado: 1 vuelo, tira con el cancelado
const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186 CANCELLED" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U3 forma E + número cancelado: 1 vuelo, tira visible con cancelado", ctxU3.byId["stat-flights"].textContent === "1" && ctxU3.byId["magic-alerts"].hidden === false && (ctxU3.byId["magic-alerts"].textContent || "").toLowerCase().includes("cancelado"), `v=${ctxU3.byId["stat-flights"].textContent} hidden=${ctxU3.byId["magic-alerts"].hidden} texto=${ctxU3.byId["magic-alerts"].textContent}`);

// U4: forma B + número en la tarjeta: 2 vuelos, 3 eventos, sin tira
const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50 01:00 DXB 15:30 EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 forma B + número: 2 vuelos, 3 eventos, sin tira", ctxU4.byId["stat-flights"].textContent === "2" && ctxU4.byId["stat-events"].textContent === "3" && ctxU4.byId["magic-alerts"].hidden === true, `v=${ctxU4.byId["stat-flights"].textContent} ev=${ctxU4.byId["stat-events"].textContent} hidden=${ctxU4.byId["magic-alerts"].hidden}`);

// U5: export Magic de la forma E + número: 3 VEVENT, EK186 dentro
const ctxU5 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU5, "u5");
ctxU5.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU5.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U5 export comparte 1 archivo", ctxU5.shareCalls.length === 1 && (ctxU5.shareCalls[0].files || []).length === 1, `share=${ctxU5.shareCalls.length}`);
if (ctxU5.shareCalls.length === 1) {
  const txt = await ctxU5.shareCalls[0].files[0].text();
  check("U5 el .ics trae 3 eventos", (txt.match(/BEGIN:VEVENT/g) || []).length === 3, `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
  check("U5 el .ics trae el EK186", txt.includes("EK186"), txt.slice(0, 300));
}

// U6: desmarcar el EK186 (forma E + número): 1 vuelo, 2 eventos (el turnaround se queda)
const ctxU6 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU6, "u6");
ctxU6.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU6.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const row186 = ctxU6.tbody.children.find((r) => (rowSummary(r) || "").includes("EK186"));
check("U6 hay fila del EK186", !!row186, `filas=${ctxU6.tbody.children.length}`);
if (row186) {
  const cb = rowCheck(row186);
  cb.checked = false;
  cb.dispatch("change");
  await sleep(30);
  check("U6 desmarcar EK186: 1 vuelo, 2 eventos (el turnaround se queda)", ctxU6.byId["stat-flights"].textContent === "1" && ctxU6.byId["stat-events"].textContent === "2", `v=${ctxU6.byId["stat-flights"].textContent} ev=${ctxU6.byId["stat-events"].textContent}`);
}

// U7: segundo ROSTER_DATA con forma E + número reemplaza al primero
const ctxU7 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU7, "u7");
ctxU7.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU7.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U7 segundo envío reemplaza: 2 vuelos, 3 eventos, sin tira", ctxU7.byId["stat-flights"].textContent === "2" && ctxU7.byId["stat-events"].textContent === "3" && ctxU7.byId["magic-alerts"].hidden === true, `v=${ctxU7.byId["stat-flights"].textContent} ev=${ctxU7.byId["stat-events"].textContent} hidden=${ctxU7.byId["magic-alerts"].hidden}`);


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("15:30 BCN 01:00 DXB EK186") && idx.includes("15:30 BCN DXB 01:00 EK186") && idx.includes("01:00 DXB 15:30 EK186") && idx.includes("15:30 JFK 01:00 DXB"));
check("F4b la pista sigue diciendo que los cancelados salen en su propio aviso", idx.includes("Los vuelos cancelados no se importan: salen en su propio aviso"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 39 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 39 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
