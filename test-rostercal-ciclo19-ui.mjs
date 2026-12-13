// Ciclo 19 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "2026-Dec-13" rechazaba el roster entero ("no dates").
//  2) Pegar "Departs at 08:15" perdía el vuelo entero.
//  3) Pegar "DXB 08:15 to BCN 12:50" perdía el vuelo entero.
//  4) Pegar "08:15 DXB - 12:50 BCN EK185" perdía el vuelo entero.
//  5) Pegar "2026-12-13T08:15 EK185 DXB BCN 12:50" perdía el vuelo entero.
//  6) Versión v3.24 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo18-ui.mjs) ---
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

// 1) Pegar fecha año-mes-día con mes en letras.
await paste("2026-Dec-13 EK185 DXB 08:15 BCN 12:50");
check("Pegar \"2026-Dec-13\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"2026-Dec-13\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar \"2026-Dec-13\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 2) Pegar "Departs at / Arrives at".
await paste("13-Dec-26 EK185 DXB Departs at 08:15 BCN Arrives at 12:50");
check("Pegar \"Departs at\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Departs at\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 3) Pegar "to BCN".
await paste("13-Dec-26 EK185 DXB 08:15 to BCN 12:50");
check("Pegar \"to BCN\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"to BCN\": el fin es la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);

// 4) Pegar horas antes que aeropuertos.
await paste("13-Dec-26 08:15 DXB - 12:50 BCN EK185");
check("Pegar \"08:15 DXB - 12:50 BCN EK185\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"08:15 DXB - 12:50 BCN EK185\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 5) Pegar fecha ISO con hora pegada.
await paste("2026-12-13T08:15 EK185 DXB BCN 12:50");
check("Pegar \"2026-12-13T08:15\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"2026-12-13T08:15\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 6) Control de seguridad: sin guion, report+salida no se lee como salida.
await paste("13-Dec-26 06:45 DXB 08:15 BCN EK185");
check("Pegar \"06:45 DXB 08:15 BCN EK185\" sin guion: 0 eventos (no se inventa)", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"06:45 DXB 08:15 BCN EK185\" sin guion: aviso de 1 tramo sin interpretar", byId["summary"].innerHTML.includes("1 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 7) Pegar el mes completo de diciembre 2026 por la interfaz.
await paste(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
check("Pegar diciembre 2026: 24 de 24 eventos incluidos", byId["summary"].innerHTML.includes("24 de 24 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar diciembre 2026: 4 tramos sin interpretar (llegadas que faltan)", byId["summary"].innerHTML.includes("4 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 8) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"2026-Dec-13\"", html.includes("2026-Dec-13"));
check("index.html: la pista menciona \"Departs at\"", html.includes("Departs at"));
check("index.html: la pista menciona \"to BCN\"", html.includes("to BCN"));
check("index.html: la pista menciona \"2026-12-13T08:15\"", html.includes("2026-12-13T08:15"));
check("index.html: la pista sigue mencionando 13/12", html.includes("13/12"));
check("index.html: la pista sigue mencionando el sufijo de zona pegado (08:15 GMT+4)", html.includes("08:15 GMT+4"));

// 9) La interfaz v3.24: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.24", html.includes("RosterCal v3.24"));
check("sw.js versión de caché v3.24", sw.includes("rostercal-v3.24"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.24", ics.includes("PRODID:-//RosterCal v3.24//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 10) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^\"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 11) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 12) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 19) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
