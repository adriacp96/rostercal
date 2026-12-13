// Ciclo 17 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "08:15 GMT+4" / "08:15Z" / "08:15 LT" perdía el vuelo entero.
//  2) Pegar "Bus 15:00" o "Hotel check-in 15:00" detrás de un vuelo lo
//     convertía en fin de servicio (el evento terminaba 2 h 10 min tarde).
//  3) Pegar "E-Gate 06:15" antes o detrás del vuelo lo convertía en
//     report (el evento empezaba 30 min antes).
//  4) Pegar "SDO" quedaba como código no reconocido y el día no se importaba.
//  5) Versión v3.26 en pie, caché del service worker, PRODID del .ics,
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

// 1) Pegar con sufijo de zona pegado: GMT+4, Zulu y LT.
await paste("13-Dec-26 EK185 DXB 08:15 GMT+4 BCN 12:50");
check("Pegar GMT+4: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar GMT+4: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15Z BCN 12:50Z");
check("Pegar 08:15Z: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 LT BCN 12:50 LT");
check("Pegar LT: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 2) Pegar Bus / Hotel check-in detrás del vuelo: el fin es la llegada.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Bus 15:00");
check("Pegar Bus 15:00: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar Bus 15:00: el fin es la llegada (11:50 UTC), no el bus", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel check-in 15:00");
check("Pegar Hotel check-in: el fin es la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 13:20 Bus 15:00");
check("Pegar duración + fin + bus: el fin es el fin de servicio (12:20 UTC)", rows()[0].children[4].innerHTML.includes("12:20"), rows()[0].children[4].innerHTML);

// 3) Pegar E-Gate antes o detrás del vuelo: no es el report.
await paste("13-Dec-26 E-Gate 06:15 EK185 DXB 08:15 BCN 12:50");
check("Pegar E-Gate antes: el inicio es la salida (04:15 UTC), no 02:15", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 E-Gate 06:15");
check("Pegar E-Gate detrás: el inicio es la salida (04:15 UTC)", rows()[0].children[3].innerHTML.includes("04:15"), rows()[0].children[3].innerHTML);

// 4) Pegar SDO: día libre programado, día completo.
await paste("13-Dec-26 SDO");
check("Pegar SDO: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar SDO: día completo en la vista previa", rows()[0].children[3].innerHTML.includes("Día completo"), rows()[0].children[3].innerHTML);

// 5) Pegar un vuelo cancelado junto a uno válido (regresión ciclo 16).
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00");
check("Pegar CANCELLED + válido: 1 de 1 eventos incluidos", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar CANCELLED + válido: caja de cancelados con EK185", byId["warnings"].innerHTML.includes("cancelados (1)") && byId["warnings"].innerHTML.includes("EK185"), byId["warnings"].innerHTML);

// 6) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona 13/12", html.includes("13/12"));
check("index.html: la pista menciona el sufijo de zona pegado (08:15 GMT+4)", html.includes("08:15 GMT+4"));
check("index.html: la pista menciona la hora zulú (08:15Z)", html.includes("08:15Z"));
check("index.html: la pista dice que los cancelados no se importan", html.includes("cancelados no se importan"));
check("index.html: el consejo dice que los cancelados no se importan", html.includes("Un vuelo cancelado <strong>no se importa</strong>"));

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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 17) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
