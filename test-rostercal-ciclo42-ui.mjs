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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c42u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


const rowDate = (row) => row.children[1]?.textContent || "";


// Ciclo 42 — interfaz: aeropuerto entre paréntesis, ON CALL, fecha
// numérica con espacios, etiquetas con dos puntos, "Planned
// departure", etiqueta suelta (M1/M2) y CRLF en la tarjeta Magic;
// (IST) como control con tira ámbar. Harness DOM mínimo copiado de la
// suite del ciclo 41.

async function magicCard(tag, text) {
  const ctx = setupStubs({ search: "?magic=true", embedded: true });
  await loadUI(ctx, tag);
  ctx.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text }, origin: "https://adriacp96.github.io" });
  await sleep(60);
  return ctx;
}
const magicStats = (ctx) => [ctx.byId["stat-flights"].textContent, ctx.byId["stat-events"].textContent, ctx.byId["magic-alerts"].hidden];

let ctx = await magicCard("u1", "13-Dec-26 EK185 (DXB) 08:15 (BCN) 12:50");
check("U1 (DXB) en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u2", "13-Dec-26 ON CALL 08:00-16:00");
check("U2 ON CALL en la tarjeta: 0 vuelos, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["0","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u3", "13 12 26 EK185 DXB 08:15 BCN 12:50");
check("U3 fecha con espacios en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u4", "13-Dec-26 EK185 DXB STD: 08:15 BCN STA: 12:50");
check("U4 STD:/STA: en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u5", "13-Dec-26 EK185 DXB Planned departure 08:15 BCN 12:50");
check("U5 Planned departure en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u6", "13-Dec-26 EK185 DXB 08:15 Arr 12:50 BCN");
check("U6 Arr tras la salida en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u7", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\r\n14-Dec-26 EK186 BCN 15:30 DXB 01:00");
check("U7 CRLF en la tarjeta: 2 vuelos, 3 eventos, sin tira", JSON.stringify(magicStats(ctx)) === '["2","3",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u8", "13-Dec-26 EK185 DXB 08:15 (IST) BCN 12:50");
check("U8 (IST) en la tarjeta: 0 vuelos, 0 eventos, tira ámbar", JSON.stringify(magicStats(ctx)) === '["0","0",false]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u9", "13-Dec-26 EK185 (DXB) 08:15 (BCN) 12:50");
ctx.byId["magic-btn-export"].dispatch("click");
await sleep(60);
check("U9 export comparte 1 archivo", ctx.shareCalls.length === 1 && (ctx.shareCalls[0].files || []).length === 1, `share=${ctx.shareCalls.length}`);
if (ctx.shareCalls.length === 1) {
  const txt = await ctx.shareCalls[0].files[0].text();
  check("U9 el .ics trae 1 evento EK185", (txt.match(/BEGIN:VEVENT/g) || []).length === 1 && txt.includes("EK185"), `vevent=${(txt.match(/BEGIN:VEVENT/g) || []).length}`);
}

ctx = await magicCard("u10", "13-Dec-26 ON CALL");
check("U10 ON CALL solo en la tarjeta: 0 vuelos, 0 eventos, tira ámbar", JSON.stringify(magicStats(ctx)) === '["0","0",false]', JSON.stringify(magicStats(ctx)));


// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("EK185 (DXB) 08:15 (BCN) 12:50") && idx.includes("STD: 08:15") && idx.includes("STA: 12:50") && idx.includes("Planned departure 08:15") && idx.includes("13 12 26") && idx.includes("ON CALL 08:00-16:00") && idx.includes("EK185 Dep 08:15 DXB BCN 12:50") && idx.includes("EK185 DXB 08:15 Arr 12:50 BCN"));
check("F4b la pista sigue diciendo que los cancelados salen en su propio aviso", idx.includes("Los vuelos cancelados no se importan: salen en su propio aviso"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 42 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 42 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
