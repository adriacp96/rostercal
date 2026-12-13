// Ciclo 36 — interfaz: la ventana de duty del propio vuelo ("Duty:
// 06:45-13:20", "Duty ends 13:20") ya no dispara la tira ámbar en la
// tarjeta Magic, pero un Standby en día con vuelo sí avisa (control);
// ruta con "to", fecha pegada con guion y clave-valor en la tarjeta;
// en Revisar, el vuelo con Duty sale el 13; export Magic del vuelo con
// "to" trae 1 evento a las 04:15Z. Harness DOM mínimo copiado de la
// suite del ciclo 35.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c36u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


const rowDate = (row) => row.children[1]?.textContent || "";

// ============ U1: vuelo con "Duty: rango" no dispara la tira ámbar ============
const DUTY_RANGE = "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45-13:20";
const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: DUTY_RANGE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U1 Duty rango: 1 evento", ctxU1.byId["stat-events"].textContent === "1" && ctxU1.byId["stat-flights"].textContent === "1", `ev=${ctxU1.byId["stat-events"].textContent} v=${ctxU1.byId["stat-flights"].textContent}`);
check("U1 Duty rango: sin tira ámbar", ctxU1.byId["magic-alerts"].hidden === true, `hidden=${ctxU1.byId["magic-alerts"].hidden} txt=${ctxU1.byId["magic-alerts"].textContent}`);

// ============ U2: vuelo con "Duty ends" no dispara la tira ámbar ============
const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty ends 13:20" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U2 Duty ends: 1 evento, sin tira ámbar", ctxU2.byId["stat-events"].textContent === "1" && ctxU2.byId["magic-alerts"].hidden === true, `ev=${ctxU2.byId["stat-events"].textContent} hidden=${ctxU2.byId["magic-alerts"].hidden}`);

// ============ U3: Standby en día con vuelo SÍ avisa (control) ============
const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 08:00-16:00" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U3 Standby en día con vuelo: 1 evento y tira ámbar visible", ctxU3.byId["stat-events"].textContent === "1" && ctxU3.byId["magic-alerts"].hidden === false, `ev=${ctxU3.byId["stat-events"].textContent} hidden=${ctxU3.byId["magic-alerts"].hidden}`);

// ============ U4: ruta con "to" en la tarjeta ============
const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB to BCN 08:15 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 ruta con to: 1 vuelo, 1 evento", ctxU4.byId["stat-flights"].textContent === "1" && ctxU4.byId["stat-events"].textContent === "1", `v=${ctxU4.byId["stat-flights"].textContent} ev=${ctxU4.byId["stat-events"].textContent}`);

// ============ U5: fecha pegada con guion en la tarjeta ============
const ctxU5 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU5, "u5");
ctxU5.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "EK185-13DEC DXB 08:15 BCN 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U5 fecha pegada con guion: 1 vuelo, 1 evento", ctxU5.byId["stat-flights"].textContent === "1" && ctxU5.byId["stat-events"].textContent === "1", `v=${ctxU5.byId["stat-flights"].textContent} ev=${ctxU5.byId["stat-events"].textContent}`);
check("U5 mes: Diciembre 2026", (ctxU5.byId["magic-month-title"].textContent || "").includes("Diciembre 2026"), ctxU5.byId["magic-month-title"].textContent);

// ============ U6: clave-valor en la tarjeta ============
const ctxU6 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU6, "u6");
ctxU6.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "Date: 13-Dec-26 Flight: EK185 From: DXB 08:15 To: BCN 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U6 clave-valor: 1 vuelo, 1 evento", ctxU6.byId["stat-flights"].textContent === "1" && ctxU6.byId["stat-events"].textContent === "1", `v=${ctxU6.byId["stat-flights"].textContent} ev=${ctxU6.byId["stat-events"].textContent}`);

// ============ U7: en Revisar, el vuelo con Duty sale el 13 y sin aviso ============
const ctxU7 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU7, "u7");
ctxU7.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: DUTY_RANGE }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU7.byId["magic-btn-review"].dispatch("click");
await sleep(30);
const row185 = ctxU7.tbody.children.find((r) => (rowSummary(r) || "").includes("EK185"));
check("U7 hay fila del EK185 en Revisar", !!row185, `filas=${ctxU7.tbody.children.length}`);
if (row185) check("U7 el EK185 sale fechado el 2026-12-13", rowDate(row185) === "2026-12-13", rowDate(row185));

// ============ U8: export Magic del vuelo con "to" trae 1 evento a las 04:15Z ============
const ctxU8 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU8, "u8");
ctxU8.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB to BCN 08:15 12:50" }, origin: "https://adriacp96.github.io" });
await sleep(60);
ctxU8.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U8 export Magic comparte 1 archivo", ctxU8.shareCalls.length === 1 && (ctxU8.shareCalls[0].files || []).length === 1, `share=${ctxU8.shareCalls.length}`);
if (ctxU8.shareCalls.length === 1) {
  const f = ctxU8.shareCalls[0].files[0];
  const txt = await f.text();
  check("U8 el .ics trae 1 evento", (txt.match(/BEGIN:VEVENT/g) || []).length === 1, `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
  check("U8 el EK185 empieza a las 04:15Z", txt.includes("DTSTART:20261213T041500Z"), txt.slice(0, 300));
}

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 DXB to BCN 08:15 12:50") && idx.includes("Date: 13-Dec-26 Flight: EK185 From: DXB 08:15 To: BCN 12:50") && idx.includes("EK185-13DEC DXB 08:15 BCN 12:50") && idx.includes("EK185-186 DXB-BCN 08:15-12:50 / 15:30-01:00"));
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

console.log(failures === 0 ? "CICLO 36 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 36 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
