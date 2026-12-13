// Ciclo 6 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo:
//  1) El resumen no contaba los standby ni los duties generales
//     (entrevistas, oficina...): las partes no sumaban el total y un mes
//     con standby parecía tener eventos perdidos.
//  2) Los avisos del parser (p. ej. fin de servicio no determinado) se
//     generaban pero no se mostraban en ningún sitio: se perdían.
//  3) El campo de mes por defecto no existía: el formato antiguo "01 Mon"
//     se fechaba con el mes actual en silencio.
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
function paste(text) {
  byId["input"].value = text;
  byId["btn-convert"].dispatch("click");
}

// 1) El resumen cuenta standby y otros duties
paste("13-Dec-26 SBY 0600-1800\n14-Dec-26 IV 09:00-11:00");
check("Resumen: cuenta 1 standby", byId["summary"].innerHTML.includes("1 standby"), byId["summary"].innerHTML);
check("Resumen: cuenta 1 otros duties", byId["summary"].innerHTML.includes("1 otros duties"), byId["summary"].innerHTML);
check("Resumen: el total sigue siendo 2 de 2", byId["summary"].innerHTML.includes("2 de 2 eventos incluidos"), byId["summary"].innerHTML);

// 2) Los avisos del parser se muestran en ámbar. El caso del autobús
// ya no avisa (ciclo 17: el fin de servicio 13:20 se determina y el
// evento termina 12:20Z), así que el aviso se prueba con un segmento
// que sigue sin poderse resolver: duración + fin de servicio + dos
// horas sueltas más (13:20, 14:00 y 15:00 tras excluir la duración).
paste("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20 14:00 15:00");
check("Avisos: se muestra el de fin de servicio no determinado", byId["warnings"].innerHTML.includes("fin de servicio"), byId["warnings"].innerHTML);
check("Avisos: el aviso usa la clase warn (ámbar)", byId["warnings"].innerHTML.includes("alert warn"), byId["warnings"].innerHTML);
check("Avisos: la vista previa muestra el fin en la llegada (11:50 UTC)", rows()[0].children[4].innerHTML.includes("11:50"), rows()[0].children[4].innerHTML);

// 3) Mes por defecto para el formato antiguo
check("Mes: al arrancar tiene un mes YYYY-MM", /^\d{4}-\d{2}$/.test(byId["month"].value), byId["month"].value);
byId["month"].value = "2027-01";
paste("01 Mon XX\n02 Tue XX");
check("Mes 2027-01 + legacy '01 Mon': primera fila 2027-01-01", rows()[0].children[1].textContent === "2027-01-01", rows()[0].children[1].textContent);
check("Mes 2027-01 + legacy '02 Tue': segunda fila 2027-01-02", rows()[1].children[1].textContent === "2027-01-02", rows()[1].children[1].textContent);
byId["month"].value = "2026-12";
paste("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50");
check("Mes por defecto NO pisa una fecha completa del texto", rows()[0].children[1].textContent === "2026-12-13", rows()[0].children[1].textContent);

// 4) El ejemplo sigue funcionando igual
byId["btn-example"].dispatch("click");
check("Ejemplo: 12 filas en la vista previa", rows().length === 12, `filas=${rows().length}`);
check("Ejemplo: Importar activado", byId["btn-import"].disabled === false);

// 5) La interfaz v3.5: versión y archivos sin URLs externas
const html = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.45", html.includes("RosterCal v3.45"));
check("index.html tiene campo de mes", html.includes('id="month"'));
check("index.html cabeceras de tabla con scope", html.includes('scope="col"'));
check("index.html meta mobile-web-app-capable", html.includes('name="mobile-web-app-capable"'));
check("sw.js versión de caché v3.45", sw.includes("rostercal-v3.45"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 6) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
