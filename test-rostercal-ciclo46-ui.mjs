// Ciclo 46 — interfaz: tarjeta Magic con los formatos nuevos del ciclo
// 46 (rangos con "de"/"al" en español, rangos ISO, código antes de fecha
// suelta, "Rest 25:05" como nota tras el vuelo, "+1" contradictorio
// que se importa, código desconocido antes de fecha con tira, diciembre
// 2026, hotel con dirección sin aviso falso de IV). Harness DOM mínimo
// copiado de la suite del ciclo 45.
// Sonda 46-ui — tarjeta Magic con los formatos nuevos del ciclo 46.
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

function setupStubs({ search, embedded } = {}) {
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
        readText: async () => clipboardText,
        writeText: async (t) => { clipboardWrites.push(t); },
      },
      canShare: () => true,
      share: async (data) => { shareCalls.push(data); },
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c46u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}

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

let ctx = await magicCard("u1", "LV 6 al 11 de diciembre de 2026");
check("U1 rango con 'de'/'al' en la tarjeta: 0 vuelos, 6 eventos, sin tira", JSON.stringify(magicStats(ctx)) === '["0","6",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u2", "LV 2026-12-06 - 2026-12-11");
check("U2 rango ISO en la tarjeta: 0 vuelos, 6 eventos, sin tira", JSON.stringify(magicStats(ctx)) === '["0","6",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u3", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 25:05");
check("U3 Rest 25:05 tras el vuelo en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u4", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 14-Dec-26 08:00-16:00");
check("U4 código antes de fecha suelta en la tarjeta: 1 vuelo, 2 eventos, sin tira", JSON.stringify(magicStats(ctx)) === '["1","2",true]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u5", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1");
check("U5 +1 contradictorio en la tarjeta: 1 vuelo, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["1","1",true]', JSON.stringify(magicStats(ctx)));
let ics = await exportICS(ctx);
check("U5 el .ics trae el EK185 el 13 a las 04:15Z (llegada mismo día)", ics && ics.includes("DTSTART:20261213T041500Z"), ics ? `${ics.match(/DTSTART:20261213T041500Z/)?.[0] || "sin 04:15Z"}` : "sin export");

ctx = await magicCard("u6", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nZZZ 14-Dec-26");
check("U6 código desconocido antes de fecha en la tarjeta: 1 vuelo, 1 evento, tira ámbar", JSON.stringify(magicStats(ctx)) === '["1","1",false]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u7", ROSTER);
check("U7 diciembre 2026 en la tarjeta: 6 vuelos, 24 eventos", JSON.stringify(magicStats(ctx)) === '["6","24",false]', JSON.stringify(magicStats(ctx)));

ctx = await magicCard("u8", "13-Dec-26 XX\nHotel: Melia Sky, Carrer de Pere IV 272");
check("U8 hotel con dirección en la tarjeta: 0 vuelos, 1 evento, sin tira", JSON.stringify(magicStats(ctx)) === '["0","1",true]', JSON.stringify(magicStats(ctx)));



// ============ FASE F: versión v3.45, pista y sin nada externo ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const idx = readFileSync(`${DIR}/index.html`, "utf8");
const icsFile = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", icsFile.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("LV 6 al 11 de diciembre de 2026") && idx.includes("LV 2026-12-06 - 2026-12-11") && idx.includes("Standby 14-Dec-26 08:00-16:00") && idx.includes("Rest 25:05") && idx.includes("EK185 DXB 08:15 BCN 12:50 +1"));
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

console.log(failures === 0 ? "CICLO 46 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 46 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
