// Ciclo 43 — interfaz: FDP y Duty propio sin tira ámbar en la tarjeta
// Magic; forma F (segunda pata Dep/Arr sin aeropuertos) con tira ámbar
// y evento terminando en la llegada; rango primero con número en medio.
// Harness DOM mínimo copiado de la suite del ciclo 42.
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c43u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


const rowDate = (row) => row.children[1]?.textContent || "";


// Ciclo 43 — interfaz: FDP y Duty propio sin tira ámbar en la tarjeta
// Magic; forma F (segunda pata Dep/Arr sin aeropuertos) con tira ámbar
// y evento terminando en la llegada; rango primero con número en medio.

async function magicCard(tag, text) {
  const ctx = setupStubs({ search: "?magic=true", embedded: true });
  await loadUI(ctx, tag);
  ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text }, origin: "https://adriacp96.github.io" });
  await sleep(60);
  return ctx;
}
const magicStats = (ctx) => [ctx.byId["stat-flights"].textContent, ctx.byId["stat-events"].textContent, ctx.byId["magic-alerts"].hidden];
async function exportICS(ctx) {
  ctx.byId["magic-btn-export"].dispatch("click");
  await sleep(60);
  if (ctx.shareCalls.length !== 1) return null;
  return ctx.shareCalls[0].files[0].text();
}

let ctx = await magicCard("u1", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 06:35");
check("U1 FDP en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));
let ics = await exportICS(ctx);
check("U1 el .ics empieza a las 04:15Z (no al FDP)", ics && ics.includes("DTSTART:20261213T041500Z"), ics ? ics.match(/DTSTART:[^\r]+/)?.[0] : "sin export");

ctx = await magicCard("u2", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 15:30 Arr 01:00 EK186");
check("U2 forma F en la tarjeta: 1 vuelo, 1 evento, tira ámbar", JSON.stringify(magicStats(ctx)) === '["1","1",false]', JSON.stringify(magicStats(ctx)));
ics = await exportICS(ctx);
check("U2 el .ics trae 1 evento terminando a las 11:50Z", ics && (ics.match(/BEGIN:VEVENT/g) || []).length === 1 && ics.includes("DTEND:20261213T115000Z"), ics ? ics.match(/DTEND:[^\r]+/)?.[0] : "sin export");

ctx = await magicCard("u3", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty 06:45-13:20");
check("U3 Duty propio en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));
ics = await exportICS(ctx);
check("U3 el .ics va de 02:45Z a 12:20Z", ics && ics.includes("DTSTART:20261213T024500Z") && ics.includes("DTEND:20261213T122000Z"), ics ? `${ics.match(/DTSTART:[^\r]+/)?.[0]} ${ics.match(/DTEND:[^\r]+/)?.[0]}` : "sin export");

ctx = await magicCard("u4", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFlight Duty Period 06:35");
check("U4 Flight Duty Period en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u5", "13-Dec-26 08:15-12:50 EK185 DXB-BCN");
check("U5 rango primero con número en medio: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u6", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSTD 15:30 STA 01:00 EK186");
check("U6 STD/STA sin aeropuertos: 1 vuelo, 1 evento, tira ámbar", JSON.stringify(magicStats(ctx)) === '["1","1",false]', JSON.stringify(magicStats(ctx)));


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const icsFile = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", icsFile.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("FDP 06:35") && idx.includes("08:15-12:50 EK185 DXB-BCN") && idx.includes("Dep 15:30 Arr 01:00 EK186") && idx.includes("Duty 06:45-13:20"));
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

console.log(failures === 0 ? "CICLO 43 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 43 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
