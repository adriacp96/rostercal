// Ciclo 18 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "13 Dec, 2026" perdía el año (se heredaba en silencio) y
//     pegar "2026.12.13" rechazaba el roster entero.
//  2) Pegar dos filas del mismo día perdía el report del segundo vuelo
//     (el EK186 empezaba en la salida, 14:30Z, en vez de en su report,
//     13:25Z).
//  3) Pegar "Time Away 02d 05h30", "Bus 05:15" o "Hotel 05:15" detrás
//     de un vuelo lo convertía en report (el evento empezaba 3 h antes).
//  4) Pegar "Hotel Melia Sky Barcelona 15:00" o "Accommodation ...
//     15:00" detrás de un vuelo lo convertía en fin de servicio (el
//     evento terminaba 2 h 10 min tarde).
//  5) Pegar dos horas peladas tras el vuelo ("06:45 13:20") perdía el
//     report en silencio (el evento empezaba en la salida).
//  6) Versión v3.45 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo15-ui.mjs) ---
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

// 1) Pegar fechas con coma e ISO con puntos.
await paste("13 Dec, 2026 EK185 DXB 08:15 BCN 12:50");
check("Pegar \"13 Dec, 2026\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"13 Dec, 2026\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
await paste("2026.12.13 EK185 DXB 08:15 BCN 12:50");
check("Pegar \"2026.12.13\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"2026.12.13\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 2) Pegar dos filas del mismo día: el segundo vuelo trae su report.
await paste("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20\n13-Dec-26 14:25 186 BCN 15:30 DXB 01:00 06:30 01:30");
check("Pegar dos filas mismo día: 3 de 3 eventos incluidos (2 vuelos + turnaround)", byId["summary"].innerHTML.includes("3 de 3 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar dos filas mismo día: el EK186 empieza en su report (13:25 UTC)", rows()[2].children[3].innerHTML.includes("13:25"), rows()[2].children[3].innerHTML);
check("Pegar dos filas mismo día: el EK185 termina en su fin de servicio (12:20 UTC)", rows()[0].children[4].innerHTML.includes("12:20"), rows()[0].children[4].innerHTML);

// 3) Pegar horas con etiqueta detrás del vuelo: no son report ni fin.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime Away 02d 05h30");
check("Pegar Time Away 02d 05h30: el inicio es la salida (04:15 UTC), no 01:15", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus 05:15");
check("Pegar Bus 05:15: el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona 15:00");
check("Pegar Hotel Melia Sky Barcelona 15:00: el fin es la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAccommodation Melia Sky Barcelona 15:00");
check("Pegar Accommodation ... 15:00: el fin es la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 05:15");
check("Pegar Check-in 05:15: es el report (01:15 UTC), check-in = report en Emirates", rows()[0].children[3].innerHTML.includes("01:15"), rows()[0].children[3].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 15:00");
check("Pegar Check-in 15:00 tras la llegada: es el del hotel, el fin es la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);

// 4) Pegar dos horas peladas tras el vuelo: report + fin de servicio.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 06:45 13:20");
check("Pegar dos horas peladas: el inicio es el report (02:45 UTC)", rows()[0].children[3].innerHTML.includes("02:45"), rows()[0].children[3].innerHTML);
check("Pegar dos horas peladas: el fin es el fin de servicio (12:20 UTC)", rows()[0].children[4].innerHTML.includes("12:20"), rows()[0].children[4].innerHTML);

// 5) Pegar un "+1" contradictorio: se importa ignorando el marcador
// (ciclo 46: como el "(+1)", que ya se ignoraba).
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1");
check("Pegar \"+1\" contradictorio: 1 de 1 eventos incluidos", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"+1\" contradictorio: sin tramos sin interpretar", !byId["summary"].innerHTML.includes("tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 6) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"13 Dec, 2026\"", html.includes("13 Dec, 2026"));
check("index.html: la pista menciona \"2026.12.13\"", html.includes("2026.12.13"));
check("index.html: la pista sigue mencionando 13/12", html.includes("13/12"));
check("index.html: la pista sigue mencionando el sufijo de zona pegado (08:15 GMT+4)", html.includes("08:15 GMT+4"));
check("index.html: la pista dice que los cancelados no se importan", html.includes("cancelados no se importan"));

// 7) La interfaz v3.45: versión y archivos sin URLs externas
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 18) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
