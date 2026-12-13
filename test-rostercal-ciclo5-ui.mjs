// Ciclo 5 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallo real cazado en este ciclo: "Limpiar" solo vaciaba el cuadro de
// texto, pero el .ics viejo seguía en el textarea y el botón "Importar
// al calendario" seguía activado, listo para importar un mes que la
// usuaria acababa de borrar de la pantalla.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";

// --- DOM mínimo (igual que en test-rostercal-ciclo4-ui.mjs) ---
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
};
globalThis.document = documentStub;
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: { readText: async () => "", writeText: async () => {} },
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

const rows = () => tbody.children;
byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;

// 1) Cargar el ejemplo: hay resultado y se puede importar
byId["btn-example"].dispatch("click");
check("Ejemplo: 12 filas en la vista previa", rows().length === 12, `filas=${rows().length}`);
check("Ejemplo: el .ics trae EK185", byId["icsOut"].value.includes("EK185"));
check("Ejemplo: Importar activado", byId["btn-import"].disabled === false);
check("Ejemplo: tarjeta de resultado visible", byId["resultCard"].hidden === false);

// 2) Pulsar "Limpiar": no queda nada del mes anterior
byId["btn-clear"].dispatch("click");
check("Limpiar: el cuadro de texto queda vacío", byId["input"].value === "");
check("Limpiar: el textarea del .ics queda vacío", byId["icsOut"].value === "");
check("Limpiar: la tarjeta de resultado se oculta", byId["resultCard"].hidden === true);
check("Limpiar: Importar desactivado", byId["btn-import"].disabled === true);

// 3) Después de limpiar, cargar el ejemplo otra vez funciona igual
byId["btn-example"].dispatch("click");
check("Tras limpiar, el ejemplo vuelve a generar 12 filas", rows().length === 12, `filas=${rows().length}`);
check("Tras limpiar, el .ics vuelve a traer EK185", byId["icsOut"].value.includes("EK185"));
check("Tras limpiar, Importar vuelve a activarse", byId["btn-import"].disabled === false);

// 4) Limpiar con el cuadro ya vacío no rompe nada
byId["input"].value = "";
byId["btn-clear"].dispatch("click");
check("Limpiar en vacío: el .ics sigue vacío e Importar desactivado", byId["icsOut"].value === "" && byId["btn-import"].disabled === true);

// 5) La interfaz v3.5: versión y archivos sin URLs externas
const html = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.27", html.includes("RosterCal v3.27"));
check("sw.js versión de caché v3.27", sw.includes("rostercal-v3.27"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.27", ics.includes("PRODID:-//RosterCal v3.27//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 5) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
