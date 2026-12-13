// Ciclo 4 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// En Node no hay navegador: se simulan los elementos que usa ui.js para
// comprobar el flujo real, sin inventar nada:
//  cargar ejemplo -> convertir -> desmarcar un vuelo -> el .ics ya no lo
//  trae -> volver a marcarlo -> vuelve. Y "Copiar .ics" copia el texto.
//  Desmarcarlo todo desactiva "Importar al calendario".
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";

// --- DOM mínimo ---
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
let clipboardText = null;
globalThis.document = documentStub;
globalThis.window = { addEventListener() {} };
// navigator y location son solo-lectura en Node: se definen por propiedad.
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: {
      readText: async () => "",
      writeText: async (t) => { clipboardText = t; },
    },
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

const rows = () => tbody.children;
const findRow = (txt) => rows().find((tr) => tr.children[2] && tr.children[2].textContent.includes(txt));
const checkboxOf = (tr) => tr.children[0].children[0];

// 1) Cargar el ejemplo y convertir. En la página real la casilla de
// layovers viene marcada: el stub la pone en false por defecto, así que
// se marca aquí para simular la página real.
byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;
byId["btn-example"].dispatch("click");
check("Ejemplo: 12 filas en la vista previa (10 duties + 2 layovers)", rows().length === 12, `filas=${rows().length}`);
check("Ejemplo: el .ics trae EK185", byId["icsOut"].value.includes("EK185"));
check("Ejemplo: resumen '12 de 12 eventos incluidos'", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"), byId["summary"].innerHTML.slice(0, 80));
check("Ejemplo: botón Importar activado", byId["btn-import"].disabled === false);
check("Ejemplo: cada fila tiene casilla marcada", rows().every((tr) => checkboxOf(tr).checked === true));
check("Ejemplo: hay 2 layovers (LAX y BCN)", rows().filter((tr) => tr.children[2].textContent.includes("Layover")).length === 2);

// 1b) Sin la opción de layovers, no se generan
byId["opt-layover"].checked = false;
byId["btn-convert"].dispatch("click");
check("Sin layovers: 10 eventos y 0 layovers", rows().length === 10 && byId["summary"].innerHTML.includes("0 layovers/turnarounds"), `filas=${rows().length}`);
byId["opt-layover"].checked = true;
byId["btn-convert"].dispatch("click");
check("Con layovers otra vez: 12 filas", rows().length === 12);

// 2) Desmarcar el EK185: sale del .ics y del resumen
const row185 = findRow("EK185");
check("Fila EK185 encontrada", !!row185);
const cb185 = checkboxOf(row185);
cb185.checked = false;
cb185.dispatch("change");
check("Desmarcar EK185: no queda ningún evento de vuelo EK185", !/SUMMARY:✈️ EK185/.test(byId["icsOut"].value) && !/UID:ek-ek185-/.test(byId["icsOut"].value));
check("Desmarcar EK185: el .ics sigue trayendo EK186", byId["icsOut"].value.includes("EK186"));
check("Desmarcar EK185: resumen '11 de 12'", byId["summary"].innerHTML.includes("11 de 12 eventos incluidos"));
check("Desmarcar EK185: 11 eventos en el .ics", (byId["icsOut"].value.match(/BEGIN:VEVENT/g) || []).length === 11);

// 3) Volver a marcarlo: vuelve al .ics
cb185.checked = true;
cb185.dispatch("change");
check("Volver a marcar EK185: el .ics lo trae otra vez", byId["icsOut"].value.includes("EK185"));
check("Volver a marcar: resumen '12 de 12'", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"));

// 4) Copiar .ics copia el texto generado
byId["btn-copy-ics"].dispatch("click");
await new Promise((r) => setTimeout(r, 50));
check("Copiar .ics: el portapapeles tiene el .ics generado", clipboardText === byId["icsOut"].value && clipboardText.includes("BEGIN:VCALENDAR"));

// 5) Desmarcarlo todo desactiva Importar; marcar uno lo reactiva
for (const tr of rows()) { const cb = checkboxOf(tr); cb.checked = false; cb.dispatch("change"); }
check("Desmarcar todo: Importar desactivado", byId["btn-import"].disabled === true);
check("Desmarcar todo: resumen '0 de 12'", byId["summary"].innerHTML.includes("0 de 12 eventos incluidos"));
const first = checkboxOf(rows()[0]);
first.checked = true;
first.dispatch("change");
check("Marcar uno: Importar vuelve a activarse", byId["btn-import"].disabled === false);

// 6) Cuadro vacío: no queda un .ics viejo listo para importar ni visible
byId["input"].value = "";
byId["btn-convert"].dispatch("click");
check("Cuadro vacío: el textarea del .ics queda vacío", byId["icsOut"].value === "");
check("Cuadro vacío: la tarjeta de resultado se oculta", byId["resultCard"].hidden === true);
check("Cuadro vacío: Importar desactivado", byId["btn-import"].disabled === true);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 4) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
