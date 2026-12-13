// Ciclo 23 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50" perdía el
//     vuelo entero (el paréntesis tras el código IATA).
//  2) Pegar "STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185" perdía el
//     vuelo entero (la hora de salida tras la fecha, antes que los
//     aeropuertos).
//  3) Pegar "RECURRENT 08:00-16:00" quedaba como código no reconocido.
//  4) Pegar "EK185 13 Dec 2026 DXB 08:15 BCN 12:50" importaba el vuelo
//     como EK2026: el año se comía como número de vuelo.
//  5) Pegar "STD 13 Dec 2026, 08:15" solo caía como "sin asignación"
//     en silencio; y "STD ... XXX YYY ... EK185" creaba un falso
//     "Día libre (XXX)" (XXX es el marcador de aeropuerto desconocido).
//  6) Versión v3.25 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo22-ui.mjs) ---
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

// 1) Pegar la ruta con la ciudad entre paréntesis tras el código.
await paste("13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50");
check("Pegar \"DXB (Dubai)\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"DXB (Dubai)\": el inicio es 04:15 UTC", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);
check("Pegar \"DXB (Dubai)\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 2) Pegar la STD con fecha y ruta.
await paste("STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185");
check("Pegar \"STD con fecha\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"STD con fecha\": el inicio es 04:15 UTC", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 3) Pegar RECURRENT.
await paste("16-Dec-26 RECURRENT 08:00-16:00");
check("Pegar \"RECURRENT\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"RECURRENT\": el inicio es 04:00 UTC", rows()[0].children[3].innerHTML.includes("04:00"), rows()[0].children[3].innerHTML);

// 4) Pegar el número antes de la fecha: EK185, no EK2026.
await paste("EK185 13 Dec 2026 DXB 08:15 BCN 12:50");
check("Pegar \"EK185 antes de la fecha\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"EK185 antes de la fecha\": el .ics es EK185", byId["icsOut"].value.includes("EK185"), byId["icsOut"].value.slice(0, 400));
check("Pegar \"EK185 antes de la fecha\": no es EK2026", !byId["icsOut"].value.includes("EK2026"), byId["icsOut"].value.slice(0, 400));

// 5) Pegar una STD sola o con aeropuertos desconocidos: nada de libres.
await paste("STD 13 Dec 2026, 08:15");
check("Pegar \"STD sola\": 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"STD sola\": el aviso dice que parece un vuelo", byId["warnings"].innerHTML.includes("parece un vuelo"), byId["warnings"].innerHTML);
check("Pegar \"STD sola\": Importar desactivado", byId["btn-import"]?.disabled === true, `import disabled=${byId["btn-import"]?.disabled}`);
await paste("STD 13 Dec 2026, 08:15 XXX YYY 12:50 EK185");
check("Pegar \"STD con XXX\": 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"STD con XXX\": ningún día libre", !byId["summary"].innerHTML.includes("Día libre") && !byId["warnings"].innerHTML.includes("Día libre"), byId["summary"].innerHTML + byId["warnings"].innerHTML);

// 6) Pegar el mes completo de diciembre 2026 por la interfaz.
await paste(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
check("Pegar diciembre 2026: 24 de 24 eventos incluidos", byId["summary"].innerHTML.includes("24 de 24 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar diciembre 2026: 4 tramos sin interpretar (llegadas que faltan)", byId["summary"].innerHTML.includes("4 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 7) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"DXB (Dubai) 08:15\"", html.includes("DXB (Dubai) 08:15"));
check("index.html: la pista menciona \"STD 13 Dec 2026, 08:15\"", html.includes("STD 13 Dec 2026, 08:15"));
check("index.html: la pista menciona \"EK185 13 Dec 2026\"", html.includes("EK185 13 Dec 2026"));
check("index.html: la pista menciona \"RECURRENT 08:00-16:00\"", html.includes("RECURRENT 08:00-16:00"));
check("index.html: la pista sigue mencionando \"DUTY 08:00-16:00\"", html.includes("DUTY 08:00-16:00"));
check("index.html: la pista sigue mencionando \"STD 08:15 ETD 08:15\"", html.includes("STD 08:15 ETD 08:15"));

// 8) La interfaz v3.25: versión y archivos sin URLs externas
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

// 9) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 10) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 11) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 23) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
