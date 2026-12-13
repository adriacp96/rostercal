// Ciclo 20 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "DXB STD 08:15 BCN STA 12:50" perdía el vuelo entero.
//  2) Pegar "Check-in closes 07:15" empezaba el evento 03:15Z (el
//     cierre del check-in se leía como report).
//  3) Pegar "Reserve 08:00-16:00" quedaba como no interpretado.
//  4) Pegar "EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00" solo leía la ida.
//  5) Pegar "DXB 08:15 BCN 12:50 EK185" (número al final) perdía el vuelo.
//  6) Pegar "13-14 Dec LV" solo dejaba libre el 14 (el 13 se perdía).
//  7) Pegar "01-31 Dec 2026" listaba el 31 dic como "sin asignación".
//  8) Versión v3.25 en pie, caché del service worker, PRODID del .ics,
//     archivos del service worker y manifest.
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- DOM mínimo (igual que en test-rostercal-ciclo19-ui.mjs) ---
function makeEl(tag, id) {
  const listeners = {};
  const el = {
    tag, id: id || "", children: [], listeners,
    value: "", textContent: "", hidden: false, disabled: false,
    checked: false, type: "", className: "",
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
    dispatch(ev) { (listeners[ev] || []).forEach((fn) => fn({ target: el })); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute() {}, focus() {}, select() {}, click() {}, remove() {},
    classList: { add() {}, remove() {}, toggle() {} },
    scrollIntoView() {},
  };
  let _html = "";
  Object.defineProperty(el, "innerHTML", {
    get: () => _html,
    set: (v) => { _html = v; if (v === "") el.children = []; },
  });
  return el;
}
const byId = {};
const tbody = makeEl("tbody");
const docListeners = {};
const documentStub = {
  getElementById: (id) => (byId[id] ||= makeEl("div", id)),
  querySelector: (sel) => (sel === "#preview tbody" ? tbody : makeEl("div")),
  createElement: (tag) => makeEl(tag),
  addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
  body: makeEl("body"),
};
globalThis.document = documentStub;
globalThis.window = { addEventListener() {} };

let clipboardText = "";
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: { readText: async () => clipboardText, writeText: async () => {} },
    canShare: () => true,
    share: async () => {},
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });
globalThis.URL = {
  createObjectURL: () => "blob:fake",
  revokeObjectURL() {},
};

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());
byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;

async function paste(text) {
  clipboardText = text;
  byId["btn-paste"].dispatch("click");
  await sleep(30);
}
const rows = () => tbody.children;

// 1) Pegar STD/STA.
await paste("13-Dec-26 EK185 DXB STD 08:15 BCN STA 12:50");
check("Pegar \"STD/STA\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"STD/STA\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar \"STD/STA\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 2) Pegar "Check-in closes" (no es report).
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Check-in closes 07:15");
check("Pegar \"Check-in closes\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Check-in closes\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 3) Pegar "Reserve".
await paste("13-Dec-26 Reserve 08:00-16:00");
check("Pegar \"Reserve 08:00-16:00\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Reserve\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 4) Pegar ida y vuelta en una línea (2 vuelos + el turnaround entre ellos).
await paste("13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00");
check("Pegar \"EK185/186\": 3 de 3 eventos incluidos (2 vuelos + turnaround)", byId["summary"].innerHTML.includes("3 de 3 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"EK185/186\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 5) Pegar número de vuelo al final.
await paste("13-Dec-26 DXB 08:15 BCN 12:50 EK185");
check("Pegar \"DXB 08:15 BCN 12:50 EK185\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"DXB 08:15 BCN 12:50 EK185\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 6) Pegar rango corto con el mes una sola vez.
await paste("13-14 Dec LV");
check("Pegar \"13-14 Dec LV\": 2 eventos incluidos", byId["summary"].innerHTML.includes("2 de 2 eventos incluidos"), byId["summary"].innerHTML);

// 7) Pegar encabezado del mes solo: nada que importar, sin días fantasmas.
await paste("01-31 Dec 2026");
check("Pegar \"01-31 Dec 2026\": 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"01-31 Dec 2026\": ningún día sin asignar", !byId["summary"].innerHTML.includes("sin asignar"), byId["summary"].innerHTML);

// 8) Pegar el mes completo de diciembre 2026 por la interfaz.
await paste(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
check("Pegar diciembre 2026: 24 de 24 eventos incluidos", byId["summary"].innerHTML.includes("24 de 24 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar diciembre 2026: 4 tramos sin interpretar (llegadas que faltan)", byId["summary"].innerHTML.includes("4 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 9) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"STD 08:15\"", html.includes("STD 08:15"));
check("index.html: la pista menciona \"Check-in closes\"", html.includes("Check-in closes"));
check("index.html: la pista menciona \"Reserve\"", html.includes("Reserve"));
check("index.html: la pista menciona \"EK185/186\"", html.includes("EK185/186"));
check("index.html: la pista menciona \"13-14 Dec LV\"", html.includes("13-14 Dec LV"));
check("index.html: la pista menciona \"Trip 6185 DXB-BCN 13-14 Dec 2026\"", html.includes("Trip 6185 DXB-BCN 13-14 Dec 2026"));
check("index.html: la pista sigue mencionando \"2026-Dec-13\"", html.includes("2026-Dec-13"));
check("index.html: la pista sigue mencionando \"Departs at\"", html.includes("Departs at"));

// 10) La interfaz v3.25: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.25", html.includes("RosterCal v3.25"));
check("sw.js versión de caché v3.25", sw.includes("rostercal-v3.25"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.25", ics.includes("PRODID:-//RosterCal v3.25//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 11) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^\"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 12) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 13) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 20) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
