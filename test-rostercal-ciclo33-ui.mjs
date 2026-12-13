// Ciclo 33 — interfaz: ROSTER_DATA vacío no rompe nada, ROSTER_DATA dos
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
  await import(pathToFileURL(`${DIR}/ui.js`).href + `?c33u${tag}`);
  fireDomReady(ctx);
  await sleep(30);
}
const rowSummary = (row) => row.children[2]?.textContent || "";
const rowCheck = (row) => row.children[0]?.children[0];


// ============ U1: ROSTER_DATA vacío no rompe nada ============
const ctxU1 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU1, "u1");
ctxU1.byId["magic-alerts"].hidden = true; // como en el HTML: el botón nace con hidden
ctxU1.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "   \n  " }, origin: "https://adriacp96.github.io" });
await sleep(60);
const evU1 = ctxU1.documentStub.getElementById("stat-events").textContent;
check("U1 texto vacío: 0 eventos y export desactivado", (evU1 === "0" || evU1 === "") && ctxU1.byId["magic-btn-export"].disabled === true, `ev=${evU1} disabled=${ctxU1.byId["magic-btn-export"].disabled}`);
check("U1 texto vacío: sin línea de avisos", ctxU1.byId["magic-alerts"].hidden === true);

// ============ U2: ROSTER_DATA dos veces, el segundo manda ============
const ctxU2 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU2, "u2");
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ONE }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U2 primer envío: 1 evento", ctxU2.byId["stat-events"].textContent === "1", ctxU2.byId["stat-events"].textContent);
ctxU2.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: JAN }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U2 segundo envío distinto: sigue 1 evento (reemplaza, no suma)", ctxU2.byId["stat-events"].textContent === "1", ctxU2.byId["stat-events"].textContent);
check("U2 segundo envío: el mes pasa a enero 2027", (ctxU2.byId["magic-month-title"].textContent || "").includes("2027"), ctxU2.byId["magic-month-title"].textContent);

// ============ U3: avisos combinados en la tarjeta ============
const ctxU3 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU3, "u3");
ctxU3.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\nETD 09:00\n18-Dec-26 EK538 DXB 22:50 AMD" }, origin: "https://adriacp96.github.io" });
await sleep(60);
const t3 = ctxU3.byId["magic-alerts"].textContent || "";
check("U3 combinado: menciona cancelado", t3.includes("cancelado"), t3);
check("U3 combinado: menciona tramo sin interpretar", t3.includes("sin interpretar"), t3);

// ============ U4: Revisar y volver mantiene los avisos ============
const ctxU4 = setupStubs({ search: "?magic=true", embedded: true });
await loadUI(ctxU4, "u4");
ctxU4.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER }, origin: "https://adriacp96.github.io" });
await sleep(60);
check("U4 antes de revisar: avisos visibles", ctxU4.byId["magic-alerts"].hidden === false);
ctxU4.byId["magic-btn-review"].dispatch("click");
await sleep(30);
check("U4 en Revisar: vista estándar visible", ctxU4.byId["standard-ui-view"].hidden === false);
ctxU4.byId["btn-back-magic"].dispatch("click");
await sleep(30);
check("U4 al volver a Magic: avisos siguen visibles", ctxU4.byId["magic-alerts"].hidden === false && ctxU4.byId["magic-mode-view"].hidden === false, `alerts=${ctxU4.byId["magic-alerts"].hidden} magic=${ctxU4.byId["magic-mode-view"].hidden}`);

// ============ U5: pegado manual con cancelado avisa ============
const ctxU5 = setupStubs({ search: "", embedded: false });
await loadUI(ctxU5, "u5");
ctxU5.byId["magic-btn-manual"].dispatch("click");
ctxU5.byId["magic-manual-input"].value = CANCELLED_ONLY;
ctxU5.byId["magic-btn-manual-go"].dispatch("click");
await sleep(60);
check("U5 manual cancelado: avisos visibles", ctxU5.byId["magic-alerts"].hidden === false, ctxU5.byId["magic-alerts"].textContent);
check("U5 manual cancelado: dice 1 vuelo cancelado", (ctxU5.byId["magic-alerts"].textContent || "").includes("1 vuelo cancelado"), ctxU5.byId["magic-alerts"].textContent);

// ============ U6: service worker, rendimiento y vista por defecto ============
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
const cacheFiles = [...sw.matchAll(/"([^"]+\.(?:html|js|css|json|svg|png|ics))"/g)].map((m) => m[1]);
const missing = cacheFiles.filter((f) => !existsSync(`${DIR}/${f}`));
check("U6 todos los archivos de la caché del SW existen", missing.length === 0 && cacheFiles.length > 0, `cache=${cacheFiles.length} faltan=${missing.join(",")}`);
const { parseRoster } = await import(`${DIR}/app.js?c33perf`);
const t0 = Date.now();
for (let i = 0; i < 20; i++) parseRoster(ROSTER);
const ms = (Date.now() - t0) / 20;
check("U7 parsear diciembre 2026 tarda menos de 100 ms", ms < 100, `${ms.toFixed(1)} ms`);
const idx = readFileSync(`${DIR}/index.html`, "utf8");
check("U8 la vista Magic es la vista por defecto (standard-ui-view hidden en el HTML)", idx.includes('<main id="standard-ui-view" hidden>') && idx.includes('id="magic-mode-view"'));
check("U9 magic-alerts es un botón", idx.includes('<button id="magic-alerts"'));
check("U10 la tarjeta Magic menciona rostercal.click", idx.includes("rostercal.click"));

// ============ FASE F: versión v3.45, pista y sin nada externo ============
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("F1 pie con v3.45", idx.includes("RosterCal v3.45 ·"), idx.match(/RosterCal v\d+\.\d+ ·/)?.[0] || "");
check("F2 caché del service worker v3.45", sw.includes('"rostercal-v3.45"'));
check("F3 .ics de ejemplo con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));
check("F4 pista menciona los formatos nuevos del ciclo", idx.includes("Depart DXB 08:15") && idx.includes("13/12/26") && idx.includes("08.15") && idx.includes("Duty End 13:20") && idx.includes("Standby 08:00-16:00"));
check("F5 la tarjeta Magic tiene la línea de avisos", idx.includes('id="magic-alerts"') && idx.includes("magic-alerts"));
const bad = [];
for (const f of ["index.html", "app.js", "ui.js", "airports.js", "event_codes.js", "styles.css", "manifest.json", "sw.js", "bookmarklet.js"]) {
  const t = readFileSync(`${DIR}/${f}`, "utf8");
  if (/supabase/i.test(t)) bad.push(`${f}: supabase`);
  const urls = t.match(/https?:\/\/[^\s"'\\)]+/g) || [];
  for (const u of urls) if (!u.includes("rostercal.click") && !u.includes("w3.org")) bad.push(`${f}: ${u}`);
}
check("F6 sin supabase ni URLs externas (salvo rostercal.click y SVG)", bad.length === 0, bad.join("; "));

console.log(failures === 0 ? "CICLO 33 (UI): TODAS LAS COMPROBACIONES PASAN" : `CICLO 33 (UI): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
