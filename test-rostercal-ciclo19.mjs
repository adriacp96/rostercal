// Ciclo 19 — parser: fecha año-mes-día con mes en letras ("2026-Dec-13"),
// "Departs at / Arrives at", "to" entre la hora de salida y el destino,
// horas antes que aeropuertos ("08:15 DXB - 12:50 BCN EK185") y fecha ISO
// con hora pegada ("2026-12-13T08:15 EK185 DXB BCN 12:50").
// Fallos reales cazados con una sonda de 45 + 20 casos antes de arreglarlos:
//  1) "2026-Dec-13" rechazaba el roster entero: 0 eventos, "no dates".
//  2) "Departs at 08:15" / "Arrives at 12:50" perdían el vuelo entero
//     (la etiqueta con "at" no se quitaba).
//  3) "EK185 DXB 08:15 to BCN 12:50" perdía el vuelo entero y el día
//     quedaba como "parece un vuelo".
//  4) "08:15 DXB - 12:50 BCN EK185" (columnas reordenadas) perdía el
//     vuelo entero y el día quedaba como "parece un vuelo".
//  5) "2026-12-13T08:15 EK185 DXB BCN 12:50" perdía el vuelo entero: la
//     hora de salida venía pegada a la fecha y el vuelo no traía hora
//     tras el origen.
// Controles de seguridad de los arreglos (que no se coman casos buenos):
// sin guion, "06:45 DXB 08:15 BCN EK185" NO se lee como salida 06:45
// (sería el report); "2026-12-13 06:45 EK185 DXB 08:15 BCN 12:50" sigue
// empezando en el report (02:45Z), no se reescribe.
// Decisiones documentadas: RST, LOA y GND siguen sin interpretarse a
// propósito (sin base verificada de qué son en el roster de Emirates);
// AJA1 sin horas sigue sin inventar horas; un vuelo sin fecha sigue
// rechazándose con "no dates"; "Layover 25h05" solo es una duración y
// no crea un evento de layover por sí sola (los layovers salen de dos
// vuelos consecutivos).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const iso = (d) => (d ? d.toISOString() : "null");
const flights = (r) => r.events.filter((e) => e.kind === "flight");
let r;

// 1) Fecha año-mes-día con mes en letras.
r = parseRoster("2026-Dec-13 EK185 DXB 08:15 BCN 12:50", O);
check("2026-Dec-13: 1 vuelo", flights(r).length === 1, `n=${flights(r).length}`);
check("2026-Dec-13: sale 04:15Z 13 dic", flights(r)[0] && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", iso(flights(r)[0]?.depUTC));
check("2026-Dec-13: llega 11:50Z", flights(r)[0] && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("2026/Dec/13 EK185 DXB 08:15 BCN 12:50", O);
check("2026/Dec/13: 1 vuelo", flights(r).length === 1);
r = parseRoster("2026.Dec.13 EK185 DXB 08:15 BCN 12:50", O);
check("2026.Dec.13: 1 vuelo", flights(r).length === 1);
r = parseRoster("2026 December 13 EK185 DXB 08:15 BCN 12:50", O);
check("2026 December 13: 1 vuelo", flights(r).length === 1);
r = parseRoster("2027-Jan-01 EK188 BCN 20:40 DXB 06:10", O);
check("2027-Jan-01 EK188: cruce de año 19:40Z -> 02:10Z", flights(r)[0] && iso(flights(r)[0].depUTC) === "2027-01-01T19:40:00.000Z" && iso(flights(r)[0].arrUTC) === "2027-01-02T02:10:00.000Z", flights(r)[0] ? `${iso(flights(r)[0].depUTC)} -> ${iso(flights(r)[0].arrUTC)}` : "sin vuelo");
r = parseRoster("2026-Dec-13 EK185 DXB 08:15 BCN 12:50", { defaultYear: 2025, defaultMonth: 0 });
check("2026-Dec-13: el año viene del texto, no del contexto 2025", flights(r)[0] && flights(r)[0].date === "2026-12-13", flights(r)[0]?.date);

// 2) "Departs at / Arrives at".
r = parseRoster("13-Dec-26 EK185 DXB Departs at 08:15 BCN Arrives at 12:50", O);
check("Departs at / Arrives at: 1 vuelo", flights(r).length === 1);
check("Departs at: sale 04:15Z", flights(r)[0] && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB Dep. at 08:15 BCN Arr. at 12:50", O);
check("Dep. at / Arr. at: 1 vuelo", flights(r).length === 1);
r = parseRoster("Flight EK185\nDeparture at 13 Dec 2026, 08:15 Dubai (DXB)\nArrival at 13 Dec 2026, 12:50 Barcelona (BCN)", O);
check("Etiqueta par 'Departure at / Arrival at': 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB Departs 08:15 BCN Arrives 12:50", O);
check("Departs/Arrives sin 'at' (pin ciclo 14): 1 vuelo", flights(r).length === 1);

// 3) "to" entre la hora de salida y el destino.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 to BCN 12:50", O);
check("'to BCN': 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 185 DXB 08:15 to BCN 12:50", O);
check("'to' sin EK: 1 vuelo", flights(r).length === 1);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 to BCN 12:50 Duty End 13:20", O);
check("'to' + Duty End: termina 12:20Z", flights(r)[0] && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(r)[0]?.endUtc));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 TO BCN 12:50", O);
check("'TO' en mayúsculas: 1 vuelo", flights(r).length === 1);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 186 BCN 15:30 to DXB 01:00", O);
check("'to' en la segunda pata: 2 vuelos", flights(r).length === 2, `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK001 DXB 08:00 to LHR 12:00 13:00 to JFK 15:00", O);
check("'to' en escala intermedia: 2 vuelos propios", flights(r).length === 2, `n=${flights(r).length}`);
check("'to' en escala: segunda pata LHR->JFK 13:00Z->20:00Z", flights(r)[1] && iso(flights(r)[1].depUTC) === "2026-12-13T13:00:00.000Z" && iso(flights(r)[1].arrUTC) === "2026-12-13T20:00:00.000Z", flights(r)[1] ? `${iso(flights(r)[1].depUTC)} -> ${iso(flights(r)[1].arrUTC)}` : "sin segunda pata");

// 4) Horas antes que aeropuertos.
r = parseRoster("13-Dec-26 08:15 DXB - 12:50 BCN EK185", O);
check("Horas antes que aeropuertos: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 06:45 DXB 08:15 BCN EK185", O);
check("Sin guion: report+salida NO se lee como salida 06:45", flights(r).length === 0 && r.unparsed.length === 1, `vuelos=${flights(r).length} unparsed=${r.unparsed.length}`);

// 5) Fecha ISO con hora pegada.
r = parseRoster("2026-12-13T08:15 EK185 DXB BCN 12:50", O);
check("ISO con T: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("2026-12-13t08:15 EK185 DXB BCN 12:50", O);
check("ISO con t minúscula: 1 vuelo", flights(r).length === 1);
r = parseRoster("2026-12-13T08:15:00 EK185 DXB BCN 12:50", O);
check("ISO con segundos: 1 vuelo", flights(r).length === 1);
r = parseRoster("2026-12-13 08:15 EK185 DXB BCN 12:50", O);
check("ISO con espacio: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("2026-12-13 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("ISO + report: NO se reescribe mal, empieza 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", flights(r)[0] ? iso(flights(r)[0].startUtc) : "sin vuelo");

// 6) Pines de la sonda que ya pasaban (no deben romperse).
r = parseRoster("13-Dec-26 06:45 185 DXB 0815 BCN 1250", O);
check("Hora sin dos puntos (0815/1250): 02:45Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 185 DXB 8:15 BCN 12:50", O);
check("Hora de una cifra (8:15): 04:15Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 B77W", O);
check("Avión tras la llegada (B77W): 1 vuelo", flights(r).length === 1);
r = parseRoster("13-Dec-26 (Report 06:45) EK185 DXB 08:15 BCN 12:50", O);
check("Report entre paréntesis antes del vuelo: 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (Report 06:45)", O);
check("Report entre paréntesis tras el vuelo: 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (Duration 07:35)", O);
check("Duración entre paréntesis: 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z");
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 (+1)", O);
check("Llegada con (+1) entre paréntesis: 14:30Z->21:00Z", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-14T21:00:00.000Z");
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 next day", O);
check("Llegada con 'next day': 14:30Z->21:00Z", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-14T21:00:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End 13:20 Report 06:45", O);
check("Duty End antes que Report: 02:45Z->12:20Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 Flight EK185 DXB 08:15 BCN 12:50", O);
check("Palabra 'Flight' antes del EK: 1 vuelo", flights(r).length === 1);
r = parseRoster("13-Dec-26 EK185 DXB Dep 08:15 BCN Arr 12:50", O);
check("Dep/Arr cortos sin punto: 1 vuelo", flights(r).length === 1);
r = parseRoster("04-Dec-26 to 05-Dec-26 XX", O);
check("Rango de XX: 2 días libres", r.events.filter((e) => e.isAllDay && e.code === "XX").length === 2);
r = parseRoster("18-Dec-26 to 20-Dec-26 SBY 0600-1800", O);
check("Rango de standby: 3 días, nunca libres", r.events.filter((e) => e.category === "standby").length === 3 && r.events.filter((e) => e.category === "off").length === 0);
r = parseRoster("13 December 26 EK185 DXB 08:15 BCN 12:50", O);
check("Mes completo + año 2 cifras: 1 vuelo 13 dic 2026", flights(r).length === 1 && flights(r)[0].date === "2026-12-13");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 E-Gate 06:15", O);
check("eGate tras el report: 02:45Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 SICK", O);
check("SICK solo: baja de día completo", r.events.length === 1 && r.events[0].isAllDay);
r = parseRoster("13-Dec-26 AL", O);
check("AL solo: vacaciones de día completo", r.events.length === 1 && r.events[0].isAllDay);
r = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 07:35", O);
check("Solo duración tras el vuelo: 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 13:20 07:35", O);
check("Fin de servicio antes que duración: 04:15Z->12:20Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 Hotel Melia Sky Barcelona", O);
check("Línea de hotel al día siguiente: 14 dic ignorado, sin día fantasma", flights(r).length === 1 && r.unparsed.length === 0 && r.unassignedDays.length === 0);
r = parseRoster("13-Dec-26 185 DXB 08.15 BCN 12.50", O);
check("Horas con punto (08.15): 04:15Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20", O);
check("Duty End en la línea siguiente: 12:20Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 Report: 06:45\nEK185 DXB 08:15 BCN 12:50", O);
check("Report en su propia línea antes del vuelo: 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 186 BCN 15:30 DXB 01:00", O);
check("Segunda pata sin prefijo EK: 2 vuelos + layover", flights(r).length === 2 && r.events.length === 3);
r = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 13:20 07:35 06:45", O);
check("Tres horas mezcladas: 02:45Z->12:20Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\r\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\r\n", O);
check("CRLF: 2 vuelos", flights(r).length === 2);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20", O);
check("Report y Duty End en líneas separadas: 02:45Z->12:20Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B77W)", O);
check("Avión entre paréntesis tras la llegada: 1 vuelo", flights(r).length === 1);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 → BCN 12:50", O);
check("Flecha entre origen y destino: 1 vuelo", flights(r).length === 1);
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00\nDuty End 01:30", O);
check("Duty End en línea siguiente tras llegada 01:00: 21:30Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-14T21:30:00.000Z", flights(r)[0] ? iso(flights(r)[0].endUtc) : "sin vuelo");
r = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 06:45", O);
check("Report pelado tras el vuelo: 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25h05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Layover 25h05 entre vuelos: layover hasta la salida (sin report conocido)", r.events.some((e) => e.kind === "layover" && iso(e.endUtc) === "2026-12-14T14:30:00.000Z"), r.events.map((e) => `${e.kind} ${iso(e.endUtc)}`).join(" | "));

// 7) Decisiones documentadas (lo que NO se cambia).
r = parseRoster("13-Dec-26 RST", O);
check("RST: sigue sin interpretarse a propósito", r.events.length === 0 && r.unparsed.length === 1);
r = parseRoster("13-Dec-26 LOA", O);
check("LOA: sigue sin interpretarse a propósito", r.events.length === 0 && r.unparsed.length === 1);
r = parseRoster("13-Dec-26 GND", O);
check("GND: sigue sin interpretarse a propósito", r.events.length === 0 && r.unparsed.length === 1);
r = parseRoster("13-Dec-26 AJA1", O);
check("AJA1 sin horas: no se inventan horas", r.events.length === 0 && r.unparsed.length === 1);
r = parseRoster("EK185 DXB 08:15 BCN 12:50", O);
check("Vuelo sin fecha: 'no dates', sin evento inventado", r.events.length === 0 && /ninguna fecha/i.test(r.unparsed[0]?.reason || ""));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25h05", O);
check("Layover 25h05 solo: no crea un evento de layover por sí sola", r.events.length === 1 && flights(r).length === 1);

// 8) Regresión diciembre 2026 + .ics v3.27.
{
  const roster = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const rr = parseRoster(roster);
  const byF = {};
  for (const e of rr.events) if (e.flightNum) byF[e.flightNum] = e;
  check("Diciembre 2026: EK185 04:15Z->11:50Z", byF.EK185 && iso(byF.EK185.depUTC) === "2026-12-13T04:15:00.000Z" && iso(byF.EK185.arrUTC) === "2026-12-13T11:50:00.000Z");
  check("Diciembre 2026: EK186 14:30Z->21:00Z", byF.EK186 && iso(byF.EK186.arrUTC) === "2026-12-14T21:00:00.000Z");
  check("Diciembre 2026: EK215 04:45Z->22:14Z", byF.EK215 && iso(byF.EK215.depUTC) === "2026-11-30T04:45:00.000Z");
  check("Diciembre 2026: 15, 20 y 24 dic sin evento", !rr.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(rr.events);
  check("ICS v3.27: 24 eventos, CRLF, PRODID v3.27", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.27//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics), `VEVENT=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
  check("ICS v3.27: ninguna línea pasa de 75 octetos", Math.max(...ics.split("\r\n").map((l) => Buffer.byteLength(l, "utf8"))) <= 75);
  const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
  check("ICS de ejemplo en disco: PRODID v3.27 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.27//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASAN" : `\n${failures} PRUEBAS FALLAN`);
process.exit(failures === 0 ? 0 : 1);
