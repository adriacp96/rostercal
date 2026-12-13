// Ciclo 21 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "13 Dec 2026 08:15-12:50 DXB-BCN EK185" perdía el vuelo.
//  2) Pegar "Sat 13 XX" / "Sat 13 EK185..." rechazaba el texto entero
//     como "sin fechas".
//  3) Pegar "December 2026\n13 EK185..." rechazaba el texto entero
//     como "sin fechas".
//  4) Pegar "13-Dec-26 SBY" / "Reserve" quedaba como no interpretado.
//  5) Pegar "DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50" perdía
//     el vuelo entero.
//  6) Pegar "13-Dec-26 EK797 DXB 09:00 DKR 15:30" no encontraba Dakar.
//  7) Pegar "14-Dec-26 SL21" ahora importa un standby de día completo:
//     NO, sigue sin interpretarse (pines de los ciclos 9 y 14).
//  8) Versión v3.45 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo20-ui.mjs) ---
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

// 1) Pegar rango de horas primero.
await paste("13 Dec 2026 08:15-12:50 DXB-BCN EK185");
check("Pegar \"rango primero\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"rango primero\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
check("Pegar \"rango primero\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 2) Pegar weekday + día pelado.
await paste("Sat 13 XX");
check("Pegar \"Sat 13 XX\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Sat 13 XX\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
await paste("Sat 13 EK185 DXB 08:15 BCN 12:50");
check("Pegar \"Sat 13 EK185\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Sat 13 EK185\": el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 3) Pegar cabecera de mes + filas con solo el día.
await paste("December 2026\n13 EK185 DXB 08:15 BCN 12:50\n14 EK186 BCN 15:30 DXB 01:00");
check("Pegar \"December 2026 + filas\": 3 de 3 eventos incluidos (2 vuelos + layover)", byId["summary"].innerHTML.includes("3 de 3 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"December 2026 + filas\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
await paste("December 2026\n13 XX\n14 LV");
check("Pegar \"December 2026 + XX/LV\": 2 eventos incluidos", byId["summary"].innerHTML.includes("2 de 2 eventos incluidos"), byId["summary"].innerHTML);

// 4) Pegar SBY / Reserve sin horas.
await paste("13-Dec-26 SBY");
check("Pegar \"SBY\": 1 evento incluido (día completo de reserva)", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"SBY\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
await paste("13-Dec-26 Reserve");
check("Pegar \"Reserve\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 5) Pegar STD/STA + ETD/ETA duplicados.
await paste("13-Dec-26 EK185 DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50");
check("Pegar \"STD+ETD\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"STD+ETD\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
await paste("13-Dec-26 EK185 DXB STD 08:15 ETD 08:45 BCN STA 12:50 ETA 12:50");
check("Pegar \"ETD 08:45\": 1 evento incluido y aviso de retraso", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["warnings"].innerHTML.includes("DELAYED"), byId["warnings"].innerHTML);

// 6) Pegar vuelo a Dakar (DKR, aeropuerto nuevo).
await paste("13-Dec-26 EK797 DXB 09:00 DKR 15:30");
check("Pegar \"EK797 a DKR\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"EK797 a DKR\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 7) Pegar SL21: sigue sin interpretarse (control ciclos 9 y 14).
await paste("14-Dec-26 SL21");
check("Pegar \"SL21\": 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"SL21\": el aviso menciona SL21", byId["warnings"].innerHTML.includes("SL21"), byId["warnings"].innerHTML);
check("Pegar \"SL21\": Importar desactivado", byId["btn-import"]?.disabled === true || byId["btn-share"]?.disabled === true, `import disabled=${byId["btn-import"]?.disabled} share disabled=${byId["btn-share"]?.disabled}`);

// 8) Pegar el mes completo de diciembre 2026 por la interfaz.
await paste(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
check("Pegar diciembre 2026: 24 de 24 eventos incluidos", byId["summary"].innerHTML.includes("24 de 24 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar diciembre 2026: 4 tramos sin interpretar (llegadas que faltan)", byId["summary"].innerHTML.includes("4 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 9) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"08:15-12:50 DXB-BCN EK185\"", html.includes("08:15-12:50 DXB-BCN EK185"));
check("index.html: la pista menciona \"STD 08:15 ETD 08:15\"", html.includes("STD 08:15 ETD 08:15"));
check("index.html: la pista menciona \"Sat 13 EK185\"", html.includes("Sat 13 EK185"));
check("index.html: la pista menciona \"December 2026\" y \"13 EK185\"", html.includes("December 2026") && html.includes("13 EK185"));
check("index.html: la pista menciona \"SBY\" sin horas", html.includes("SBY"));
check("index.html: la pista sigue mencionando \"STD 08:15\"", html.includes("STD 08:15"));
check("index.html: la pista sigue mencionando \"Check-in closes\"", html.includes("Check-in closes"));
check("index.html: la pista sigue mencionando \"EK185/186\"", html.includes("EK185/186"));

// 10) La interfaz v3.45: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.45", html.includes("RosterCal v3.45"));
check("sw.js versión de caché v3.45", sw.includes("rostercal-v3.45"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 11) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 21) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
