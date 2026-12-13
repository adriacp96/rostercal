// Ciclo 37 — interfaz: número entre paréntesis y ruta primero con el
// número en medio en la tarjeta; segunda pata sin número con las horas
// primero (también en minúsculas y desde otro aeropuerto) que avisa en la
// tira ámbar sin alargar el evento; export Magic con 1 evento hasta las
// 11:50Z; SBY sin horas como standby de día completo sin tira; día pelado
// con el mes elegido en el campo. Harness DOM mínimo copiado de la suite
// del ciclo 36.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c37u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


const rowDate = (row) => row.children[1]?.textContent || "";

const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 DXB 08:15 - BCN 12:50 (EK185)" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U1 paréntesis: 1 vuelo, 1 evento, sin tira ámbar", ctxU1.byId["stat-flights"].textContent === "1" && ctxU1.byId["stat-events"].textContent === "1" && ctxU1.byId["magic-alerts"].hidden === true, `v=${ctxU1.byId["stat-flights"].textContent} ev=${ctxU1.byId["stat-events"].textContent} hidden=${ctxU1.byId["magic-alerts"].hidden}`);

const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 DXB-BCN EK185 08:15-12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U2 ruta primero: 1 vuelo, 1 evento", ctxU2.byId["stat-flights"].textContent === "1" && ctxU2.byId["stat-events"].textContent === "1", `v=${ctxU2.byId["stat-flights"].textContent} ev=${ctxU2.byId["stat-events"].textContent}`);

const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U3 segunda pata horas primero: 1 evento y tira ámbar visible", ctxU3.byId["stat-events"].textContent === "1" && ctxU3.byId["magic-alerts"].hidden === false, `ev=${ctxU3.byId["stat-events"].textContent} hidden=${ctxU3.byId["magic-alerts"].hidden} txt=${ctxU3.byId["magic-alerts"].textContent}`);

const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 bcn dxb 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 minúsculas: 1 evento y tira ámbar visible", ctxU4.byId["stat-events"].textContent === "1" && ctxU4.byId["magic-alerts"].hidden === false, `ev=${ctxU4.byId["stat-events"].textContent} hidden=${ctxU4.byId["magic-alerts"].hidden}`);

const ctxU5 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU5, "u5");
ctxU5.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U5 otro aeropuerto: 1 evento y tira ámbar visible", ctxU5.byId["stat-events"].textContent === "1" && ctxU5.byId["magic-alerts"].hidden === false, `ev=${ctxU5.byId["stat-events"].textContent} hidden=${ctxU5.byId["magic-alerts"].hidden}`);

const ctxU6 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU6, "u6");
ctxU6.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU6.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const row185 = ctxU6.tbody.children.find((r) => (rowSummary(r) || "").includes("EK185"));
check("U6 hay fila del EK185 en Revisar", !!row185, `filas=${ctxU6.tbody.children.length}`);
if (row185) check("U6 el EK185 sale fechado el 2026-12-13", rowDate(row185) === "2026-12-13", rowDate(row185));

const ctxU7 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU7, "u7");
ctxU7.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU7.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U7 export Magic comparte 1 archivo", ctxU7.shareCalls.length === 1 && (ctxU7.shareCalls[0].files || []).length === 1, `share=${ctxU7.shareCalls.length}`);
if (ctxU7.shareCalls.length === 1) {
  const f = ctxU7.shareCalls[0].files[0];
  const txt = await f.text();
  check("U7 el .ics trae 1 evento", (txt.match(/BEGIN:VEVENT/g) || []).length === 1, `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
  check("U7 el EK185 termina a las 11:50Z (no 14:30Z)", txt.includes("DTEND:20261213T115000Z"), txt.slice(0, 400));
}

const ctxU8 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU8, "u8");
ctxU8.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "SBY 13-Dec-26" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U8 SBY sin horas: 1 evento, 0 vuelos, sin tira ámbar", ctxU8.byId["stat-events"].textContent === "1" && ctxU8.byId["stat-flights"].textContent === "0" && ctxU8.byId["magic-alerts"].hidden === true, `ev=${ctxU8.byId["stat-events"].textContent} v=${ctxU8.byId["stat-flights"].textContent} hidden=${ctxU8.byId["magic-alerts"].hidden}`);

const ctxU9 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU9, "u9");
ctxU9.byId["month"].value = "2026-12";
ctxU9.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13 EK185 DXB 08:15 BCN 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U9 día pelado con mes 2026-12: 1 vuelo, 1 evento", ctxU9.byId["stat-flights"].textContent === "1" && ctxU9.byId["stat-events"].textContent === "1", `v=${ctxU9.byId["stat-flights"].textContent} ev=${ctxU9.byId["stat-events"].textContent}`);
check("U9 mes: Diciembre 2026", (ctxU9.byId["magic-month-title"].textContent || "").includes("Diciembre 2026"), ctxU9.byId["magic-month-title"].textContent);

const ctxU10 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU10, "u10");
ctxU10.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (EK186) BCN 15:30 DXB 01:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U10 dos patas: 2 vuelos, 3 eventos (con el turnaround)", ctxU10.byId["stat-flights"].textContent === "2" && ctxU10.byId["stat-events"].textContent === "3", `v=${ctxU10.byId["stat-flights"].textContent} ev=${ctxU10.byId["stat-events"].textContent}`);


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("DXB 08:15 BCN 12:50 (EK185)") && idx.includes("DXB-BCN EK185 08:15-12:50") && idx.includes("15:30 BCN DXB 01:00"));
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

console.log(failures === 0 ? "CICLO 37 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 37 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
