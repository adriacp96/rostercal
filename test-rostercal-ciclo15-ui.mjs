// Ciclo 15 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "AJA 1" (con espacio) perdía el día de formación.
//  2) Pegar la línea del hotel de la página Trip marcaba el día como
//     código "HOTEL" no reconocido y asustaba a la usuaria.
//  3) Pegar la fecha partida en dos líneas ("13\nDec-26") rechazaba
//     todo el texto como si no trajera fechas.
//  4) Pegar el report antes de la fecha ("06:45 13-Dec-26 EK185...")
//     empezaba el evento en la salida y perdía el report.
//  5) Pegar "ALWAYS", "LVIV" o "ALOJAMIENTO" creaba un falso día de
//     vacaciones en el calendario (prefijos /^(AL|LV)/ demasiado
//     abiertos en codeMetaFor).
//  6) Versión v3.26 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo14-ui.mjs) ---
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

// 1) Pegar "AJA 1" con espacio: antes se perdía el día de formación.
await paste("16-Dec-26 AJA 1 ART OF SERVICE 06:45-15:30");
check("Pegar AJA 1: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar AJA 1: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar AJA 1: Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar la línea del hotel de la página Trip: antes marcaba el día
// como código "HOTEL" no reconocido.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 Hotel Melia Sky Barcelona");
check("Pegar hotel: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar hotel: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 3) Pegar la fecha partida en dos líneas: antes se rechazaba todo.
await paste("13\nDec-26 EK185 DXB 08:15 BCN 12:50");
check("Pegar 13\\nDec-26: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar 13\\nDec-26: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 4) Pegar el report antes de la fecha: antes se perdía el report.
await paste("06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50");
check("Pegar report antes de la fecha: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar report antes de la fecha: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 5) Pegar "ALWAYS": antes creaba un falso día de vacaciones.
await paste("13-Dec-26 ALWAYS");
check("Pegar ALWAYS: 0 eventos incluidos (no es vacaciones)", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar ALWAYS: Importar desactivado", byId["btn-import"].disabled === true);
await paste("13-Dec-26 ALOJAMIENTO");
check("Pegar ALOJAMIENTO: 0 eventos incluidos (no es vacaciones)", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);

// 6) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona AJA 1", html.includes("AJA 1"));
check("index.html: la pista menciona la fecha partida en dos líneas", html.includes("partida en dos líneas"));
check("index.html: la pista dice que el hotel se ignora", html.includes("hotel de la página Trip se ignor"));

// 7) La interfaz v3.26: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.26", html.includes("RosterCal v3.26"));
check("sw.js versión de caché v3.26", sw.includes("rostercal-v3.26"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.26", ics.includes("PRODID:-//RosterCal v3.26//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 8) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^\"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 9) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 10) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 15) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
