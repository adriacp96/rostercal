// Ciclo 15 — parser: código AJA/AYA con espacio, día solo con hotel,
// fecha partida en dos líneas, report antes de la fecha, cambio de hora
// (DST) y 27 aeropuertos de Emirates que faltaban.
// Fallos reales cazados con una sonda de 35 casos antes de arreglarlos:
//  1) "16-Dec-26 AJA 1 ART OF SERVICE 06:45-15:30" quedaba como código
//     "AJA" no reconocido: findCode solo recomponía SQA/S/SO/SL.
//  2) "14-Dec-26 Hotel Melia Sky Barcelona" (página Trip) se marcaba
//     como código "HOTEL" no reconocido y asustaba a la usuaria.
//  3) "06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50" (report antes de la
//     fecha) empezaba el evento en la salida: el lead se descartaba.
//  4) "13\nDec-26 EK185..." se rechazaba entero como "sin fechas": la
//     fecha partida en dos líneas por una extracción de PDF no se
//     recomponía.
// La sonda también documentó el comportamiento en el cambio de hora
// (sin bug): la hora que no existe o que ocurre dos veces se resuelve
// con la primera interpretación de Node (ver sección 6), y los vuelos
// del día del cambio duran una hora menos o más según el lado.
// Además, 27 destinos de Emirates no estaban en la tabla (AGP, PMI,
// IBZ, MRS, OTP, SOF, BEG, KEF, GYD, KZN, MRV, OVB, KUF, AER, UFA,
// SVX, MCX, VOG, ESB, DLM, ADB, LPA, TFS, FUE, SVQ, FAO, VKO): un
// vuelo a cualquiera de ellos se perdía por aeropuerto desconocido.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";
import { codeMetaFor } from "/home/hatch/workspace/rostercal-mejorado/event_codes.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const flights = (r) => r.events.filter((e) => e.kind === "flight");
let r;

// 1) Código de formación con espacio: "AJA 1", "AYA 2"
r = parseRoster("16-Dec-26 AJA 1 ART OF SERVICE 06:45-15:30", O);
check("AJA 1 con espacio: 1 evento 02:45Z->11:30Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T02:45:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-16T11:30:00.000Z", r.events[0]?.startUtc?.toISOString());
check("AJA 1 con espacio: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("17-Dec-26 AYA 2 ART OF SERVICE 07:00-15:30", O);
check("AYA 2 con espacio: 1 evento 03:00Z->11:30Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-17T03:00:00.000Z", r.events[0]?.startUtc?.toISOString());
r = parseRoster("16-Dec-26 AJA1 ART OF SERVICE 06:45-15:30", O);
check("AJA1 pegado sigue igual: 02:45Z->11:30Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T02:45:00.000Z", r.events[0]?.startUtc?.toISOString());
r = parseRoster("16-Dec-26 AJA 1 06:45-15:30\n17-Dec-26 AJA 2 07:00-15:30", O);
check("AJA 1 + AJA 2 dos días: 2 eventos", r.events.length === 2, `got ${r.events.length}`);
r = parseRoster("16-Dec-26 AJA 06:45-15:30", O);
check("AJA solo sin dígito: sigue sin interpretarse (no se inventa)", r.events.length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);

// 2) Día solo con el hotel (página Trip): se ignora en silencio
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 Hotel Melia Sky Barcelona", O);
check("Hotel en el día de llegada: 1 vuelo, 0 sin interpretar, 0 sin asignación", flights(r).length === 1 && r.unparsed.length === 0 && r.unassignedDays.length === 0, `unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("14-Dec-26 Hotel Melia Sky Barcelona", O);
check("Solo hotel: 0 eventos y 0 avisos (no es un duty)", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 0, `events=${r.events.length} unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("14-Dec-26 Hotel Melia Sky Barcelona 08:00-16:00", O);
check("Hotel CON horas: sí se revisa como duty (no se traga)", r.unparsed.length === 1 && r.unparsed[0].reason.includes("HOTEL"), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel Melia Sky Barcelona", O);
check("Hotel detrás del vuelo: llega 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("14-Dec-26 Alojamiento Hotel Melia Sky Barcelona", O);
check("ALOJAMIENTO solo: también se ignora", r.events.length === 0 && r.unparsed.length === 0, `events=${r.events.length} unparsed=${r.unparsed.length}`);

// 3) Fecha partida en dos líneas (extracción de PDF)
r = parseRoster("13\nDec-26 EK185 DXB 08:15 BCN 12:50", O);
check("13\\nDec-26: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13\nDecember 2026 EK185 DXB 08:15 BCN 12:50", O);
check("13\\nDecember 2026: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13\nDec 185 DXB 08:15 BCN 12:50", O);
check("13\\nDec 185: el 185 es el vuelo, no el año (vuelo en 2026)", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", JSON.stringify(flights(r).map((f) => f.date)));
r = parseRoster("13\nDecember roster\n14-Dec-26 XX", O);
check("13\\nDecember roster: NO se inventa un 13 dic (mes sin año ni fin)", r.events.length === 1 && r.events[0].code === "XX", JSON.stringify(r.events.map((e) => e.code)));
r = parseRoster("13\nDec-26 EK185 DXB 08:15 BCN 12:50\n14\nDec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Dos fechas partidas seguidas: 2 vuelos, EK186 en 14 dic", flights(r).length === 2 && flights(r)[1].date === "2026-12-14", JSON.stringify(flights(r).map((f) => f.date)));

// 4) Report antes de la fecha
r = parseRoster("06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50", O);
check("06:45 antes de la fecha: empieza en el report 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13:20 13-Dec-26 EK185 DXB 08:15 BCN 12:50", O);
check("13:20 antes de la fecha: NO es report (fuera de la ventana 30min-4h), empieza 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Report antes de la fecha + segundo tramo: 2 vuelos, primero 02:45Z", flights(r).length === 2 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());

// 5) Vuelos reales el día del cambio de hora: la duración cambia 1 h
r = parseRoster("28-Mar-26 EK185 DXB 08:15 BCN 12:50", { defaultYear: 2026, defaultMonth: 2 });
check("28 mar BCN (CET +1): llega 11:50Z, dura 7:35", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-28T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("29-Mar-26 EK185 DXB 08:15 BCN 12:50", { defaultYear: 2026, defaultMonth: 2 });
check("29 mar BCN (CEST +2, día del cambio): llega 10:50Z, dura 6:35", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-29T10:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("28-Mar-26 EK001 DXB 08:00 LHR 12:00", { defaultYear: 2026, defaultMonth: 2 });
check("28 mar LHR (GMT): llega 12:00Z, dura 8:00", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-28T12:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("29-Mar-26 EK001 DXB 08:00 LHR 12:00", { defaultYear: 2026, defaultMonth: 2 });
check("29 mar LHR (BST +1, día del cambio): llega 11:00Z, dura 7:00", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-29T11:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("25-Oct-26 EK001 DXB 08:00 LHR 12:00", { defaultYear: 2026, defaultMonth: 9 });
check("25 oct LHR (vuelta a GMT): llega 12:00Z, dura 8:00", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-10-25T12:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("07-Mar-26 EK201 DXB 08:35 JFK 14:45", { defaultYear: 2026, defaultMonth: 2 });
check("07 mar JFK (EST -5): llega 19:45Z, dura 15:10", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-07T19:45:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("08-Mar-26 EK201 DXB 08:35 JFK 14:45", { defaultYear: 2026, defaultMonth: 2 });
check("08 mar JFK (EDT -4, día del cambio): llega 18:45Z, dura 14:10", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-03-08T18:45:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("01-Nov-26 EK201 DXB 08:35 JFK 14:45", { defaultYear: 2026, defaultMonth: 10 });
check("01 nov JFK (vuelta a EST -5): llega 19:45Z, dura 15:10", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-11-01T19:45:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 6) La hora que no existe o que ocurre dos veces: sin error, primera
// interpretación de Node (documentado, no es un bug: la hora local es
// ambigua en el roster y no hay forma de saber cuál es la buena).
r = parseRoster("29-Mar-26 EK008 LHR 01:30 DXB 12:00", { defaultYear: 2026, defaultMonth: 2 });
check("LHR 29 mar 01:30 no existe: sale 01:30Z, dura 6:30", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-03-29T01:30:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-03-29T08:00:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("25-Oct-26 EK008 LHR 01:30 DXB 12:00", { defaultYear: 2026, defaultMonth: 9 });
check("LHR 25 oct 01:30 ocurre dos veces: sale 01:30Z (primera)", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-10-25T01:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("08-Mar-26 EK202 JFK 02:30 DXB 23:00", { defaultYear: 2026, defaultMonth: 2 });
check("JFK 08 mar 02:30 no existe: sale 06:30Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-03-08T06:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("01-Nov-26 EK202 JFK 01:30 DXB 22:00", { defaultYear: 2026, defaultMonth: 10 });
check("JFK 01 nov 01:30 ocurre dos veces: sale 05:30Z (primera)", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-11-01T05:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("05-Apr-26 EK415 SYD 02:30 DXB 10:00", { defaultYear: 2026, defaultMonth: 3 });
check("SYD 05 abr 02:30 ocurre dos veces: sale 16:30Z del 4 abr", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-04-04T16:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("05-Apr-26 EK449 AKL 02:30 DXB 10:00", { defaultYear: 2026, defaultMonth: 3 });
check("AKL 05 abr 02:30 ocurre dos veces: sale 14:30Z del 4 abr", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-04-04T14:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());

// 7) Los 27 aeropuertos nuevos: vuelo DXB->destino con la zona correcta
// (llegada local 12:50 en diciembre; la UTC esperada depende del offset).
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
const NEW_AIRPORTS = [
  ["ADB", "2026-12-13T09:50:00.000Z"], ["AER", "2026-12-13T09:50:00.000Z"],
  ["AGP", "2026-12-13T11:50:00.000Z"], ["BEG", "2026-12-13T11:50:00.000Z"],
  ["DLM", "2026-12-13T09:50:00.000Z"], ["ESB", "2026-12-13T09:50:00.000Z"],
  ["FAO", "2026-12-13T12:50:00.000Z"], ["FUE", "2026-12-13T12:50:00.000Z"],
  ["GYD", "2026-12-13T08:50:00.000Z"], ["IBZ", "2026-12-13T11:50:00.000Z"],
  ["KEF", "2026-12-13T12:50:00.000Z"], ["KUF", "2026-12-13T08:50:00.000Z"],
  ["KZN", "2026-12-13T09:50:00.000Z"], ["LPA", "2026-12-13T12:50:00.000Z"],
  ["MCX", "2026-12-13T09:50:00.000Z"], ["MRS", "2026-12-13T11:50:00.000Z"],
  ["MRV", "2026-12-13T09:50:00.000Z"], ["OTP", "2026-12-13T10:50:00.000Z"],
  ["OVB", "2026-12-13T05:50:00.000Z"], ["PMI", "2026-12-13T11:50:00.000Z"],
  ["SOF", "2026-12-13T10:50:00.000Z"], ["SVQ", "2026-12-13T11:50:00.000Z"],
  ["SVX", "2026-12-13T07:50:00.000Z"], ["TFS", "2026-12-13T12:50:00.000Z"],
  ["UFA", "2026-12-13T07:50:00.000Z"], ["VKO", "2026-12-13T09:50:00.000Z"],
  ["VOG", "2026-12-13T09:50:00.000Z"],
];
for (const [code, expectedArr] of NEW_AIRPORTS) {
  const rr = parseRoster(`13-Dec-26 EK185 DXB 08:15 ${code} 12:50`, O);
  check(`Vuelo a ${code} (${AIRPORTS[code]?.city}): llega ${expectedArr.slice(11, 16)}Z`, flights(rr).length === 1 && flights(rr)[0].endUtc.toISOString() === expectedArr, flights(rr)[0]?.endUtc?.toISOString());
  check(`Código ${code} no choca con un código de duty`, codeMetaFor(code) === null, JSON.stringify(codeMetaFor(code)));
}
check("27 aeropuertos nuevos en la tabla", NEW_AIRPORTS.every(([c]) => AIRPORTS[c]), `n=${NEW_AIRPORTS.filter(([c]) => AIRPORTS[c]).length}`);

// 8) Diciembre 2026 sigue intacto y el .ics es v3.25
{
  const text = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const rr = parseRoster(text, O);
  // 4 sin interpretar POR DISEÑO: las llegadas de EK538/566/219/187 no
  // están en el archivo de prueba y nunca se inventan.
  check("Dic 2026: 24 eventos, 4 sin interpretar (llegadas no inventadas)", rr.events.length === 24 && rr.unparsed.length === 4, `events=${rr.events.length} unparsed=${rr.unparsed.length}`);
  const ics = generateICS(rr.events);
  check("ICS generado: PRODID v3.25", ics.includes("PRODID:-//RosterCal v3.25//"));
  const ek185 = rr.events.find((e) => e.kind === "flight" && e.summary.includes("EK185"));
  // Empieza en el report 06:45 (02:45Z), no en la salida, y termina en
  // el fin de servicio 13:20 BCN (12:20Z), no en la llegada: el archivo
  // de prueba trae report y fin de servicio, y así lo comprueba la
  // suite principal.
  check("Dic 2026: EK185 sigue 02:45Z->12:20Z", ek185 && ek185.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && ek185.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", ek185?.startUtc?.toISOString() + " -> " + ek185?.endUtc?.toISOString());
}

// 9) Los prefijos de codeMetaFor ya no se tragan palabras normales
// (cazado en el ciclo 15: "ALOJAMIENTO" creaba un falso día de
// vacaciones; "ALWAYS" y "LVIV", también).
// Palabras de 6+ letras que no son códigos: quedan como "sin
// asignación" (visibles en la vista previa, nunca como libres). No se
// marcan como no interpretadas porque unknownCodeToken solo señala
// palabras de 2-5 letras (una ciudad o un hotel de 6+ letras no es un
// código); lo importante es que ya no crean un falso día libre.
r = parseRoster("13-Dec-26 ALWAYS", O);
check("ALWAYS: NO es vacaciones (sin asignación, 0 eventos)", r.events.length === 0 && r.unassignedDays.length === 1, `events=${r.events.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("13-Dec-26 LVIV", O);
check("LVIV: NO es vacaciones (código no reconocido, 0 eventos)", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("LVIV"), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 AL1", O);
check("AL1 con dígito: sigue siendo vacaciones", r.events.length === 1 && r.events[0].category === "off", `got ${r.events.length}`);
r = parseRoster("13-Dec-26 LV2", O);
check("LV2 con dígito: sigue siendo vacaciones", r.events.length === 1 && r.events[0].category === "off", `got ${r.events.length}`);
r = parseRoster("13-Dec-26 XX1", O);
check("XX1: sigue siendo día libre", r.events.length === 1 && r.events[0].category === "off", `got ${r.events.length}`);
r = parseRoster("13-Dec-26 SBYXYZ", O);
check("SBYXYZ: NO es standby (sin asignación, 0 eventos)", r.events.length === 0 && r.unassignedDays.length === 1, `events=${r.events.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("13-Dec-26 382", O);
check("382 (nº de viaje suelto): sin asignación, no formación sin interpretar", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 1, `unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("13-Dec-26 ER311 08:00-16:00", O);
check("ER311 con horas: sigue siendo formación 04:00Z->12:00Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-13T04:00:00.000Z", r.events[0]?.startUtc?.toISOString());

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASAN (CICLO 15)" : `\n${failures} PRUEBAS FALLAN`);
process.exit(failures === 0 ? 0 : 1);
