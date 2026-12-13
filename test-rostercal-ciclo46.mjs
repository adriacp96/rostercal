// Ciclo 46 — parser: rangos con "de"/"al" en español ("LV 6 al 11 de
// diciembre de 2026" daba 1 evento en vez de 6; el "de" entre día y mes
// y el "al" no se entendían); rangos ISO ("LV 2026-12-06 - 2026-12-11"
// daba 1 evento + 1 día sin asignación); "Rest" con duración tras un
// vuelo ("Rest 25:05") avisaba en falso de código REST; código antes de
// una fecha suelta ("Standby 14-Dec-26 08:00-16:00") se perdía en el
// bloque del día anterior; "+1" pelado al final de la llegada
// ("12:50 +1") perdía el vuelo entero mientras que "(+1)" se ignoraba.
// Arreglos: DATE_DMY admite "de" antes del mes y "de" tras el mes;
// reescrituras de código delante de rango corto con "de"/"al";
// expansión de rangos ISO; reescritura de código delante de fecha
// suelta (solo en la misma línea: un código en su propia línea NO se
// mueve al día siguiente, ciclo 34 B8); "Rest" con duración es nota de
// operación, no código (el rango con horas sigue avisando); "DE"/"DEL"
// no son códigos; el "+1" contradictorio se ignora y vale la lectura
// del mismo día cuando la duración es plausible (0,5–20 h), como el
// "(+1)" — cambio deliberado de decisión frente a los ciclos 17/22/25,
// cuyos pines se actualizaron. Controles: "AJA" pelado sigue sin
// interpretarse (pin ciclo 15), "Sign off" solo sigue sin avisar (pin
// ciclo 41 B8); diciembre 2026, .ics v3.45.
import { parseRoster, generateICS } from "./app.js";
import { readFileSync } from "node:fs";

// Sonda ciclo 46 — formatos plausibles aún no cubiertos contra la v3.45.

let failures = 0, total = 0;
function check(name, cond, extra = "") {
  total++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);
function flight(name, text, expStart, expEnd, expDate, expUnparsed) {
  if (typeof expDate === "number") { expUnparsed = expDate; expDate = undefined; }
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes, expUnparsed = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

// --- A: rangos con "de" / "al" en español ---
count("A1 LV 6 al 11 de diciembre de 2026: 6 días", "LV 6 al 11 de diciembre de 2026", 6, 0, 0);
count("A2 LV 6-11 de diciembre de 2026: 6 días", "LV 6-11 de diciembre de 2026", 6, 0, 0);
count("A3 6-11 de diciembre de 2026 LV: 6 días", "6-11 de diciembre de 2026 LV", 6, 0, 0);
count("A4 6 al 11 de diciembre de 2026 LV: 6 días", "6 al 11 de diciembre de 2026 LV", 6, 0, 0);
count("A5 LV 06 de diciembre de 2026 - 11 de diciembre de 2026: 6 días", "LV 06 de diciembre de 2026 - 11 de diciembre de 2026", 6, 0, 0);
count("A6 06 de diciembre de 2026 - 11 de diciembre de 2026 LV: 6 días", "06 de diciembre de 2026 - 11 de diciembre de 2026 LV", 6, 0, 0);
count("A7 LV 6 to 11 de diciembre de 2026: 6 días", "LV 6 to 11 de diciembre de 2026", 6, 0, 0);
count("A8 LV 06 de diciembre de 2026 al 11 de diciembre de 2026: 6 días", "LV 06 de diciembre de 2026 al 11 de diciembre de 2026", 6, 0, 0);
count("A9 cabecera 01-31 de diciembre de 2026: 1 vuelo, sin día fantasma", "01-31 de diciembre de 2026\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", 1, 1, 0);
{
  const r = parseRoster("01-31 de diciembre de 2026\n13-Dec-26 EK185 DXB 08:15 BCN 12:50");
  check("A9b cabecera 01-31 de diciembre: 0 días sin asignación", r.unassignedDays.length === 0, `unassigned=${r.unassignedDays.length} ${r.unassignedDays.map((d) => d.date).join(",")}`);
}
count("A10 13 de diciembre de 2026 solo: sin aviso falso de código DE", "13 de diciembre de 2026", 0, 0, 0);
{
  const r = parseRoster("13 de diciembre de 2026");
  check("A10b 13 de diciembre de 2026 solo: 1 día sin asignación", r.unassignedDays.length === 1, `unassigned=${r.unassignedDays.length}`);
}

// --- B: rangos ISO ---
count("B1 LV 2026-12-06 - 2026-12-11: 6 días", "LV 2026-12-06 - 2026-12-11", 6, 0, 0);
count("B2 LV 2026-12-06 to 2026-12-11: 6 días", "LV 2026-12-06 to 2026-12-11", 6, 0, 0);
count("B3 2026-12-06 - 2026-12-11 LV: 6 días", "2026-12-06 - 2026-12-11 LV", 6, 0, 0);
count("B4 SBY DXB 2026-12-06 to 2026-12-11 08:00-16:00: 6 eventos con horas", "SBY DXB 2026-12-06 to 2026-12-11 08:00-16:00", 6, 0, 0);
{
  const r = parseRoster("2026-12-01 - 2026-12-31");
  check("B5 cabecera de mes ISO sola: 0 eventos, 0 días sin asignación", r.events.length === 0 && r.unassignedDays.length === 0, `eventos=${r.events.length} unassigned=${r.unassignedDays.length}`);
}
count("B6 cabecera de viaje DMY con vuelo en la misma línea: se rechaza entero, sin fechas inventadas", "06-Dec-26 - 11-Dec-26 EK185 DXB 08:15 BCN 12:50", 0, 0, 1);
count("B7 cabecera de viaje ISO con vuelo en la misma línea: se rechaza entero, sin fechas inventadas", "2026-12-06 - 2026-12-11 EK185 DXB 08:15 BCN 12:50", 0, 0, 1);

// --- C: código antes de una fecha suelta ---
count("C1 Standby 14-Dec-26 08:00-16:00 tras un día con vuelo: 1 vuelo + 1 standby", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 14-Dec-26 08:00-16:00", 2, 1, 0);
count("C2 SBY 2026-12-14 08:00-16:00 tras un día con vuelo: 1 vuelo + 1 standby", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSBY 2026-12-14 08:00-16:00", 2, 1, 0);
count("C3 Standby December 14, 2026 08:00-16:00 tras un día con vuelo: 2 eventos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby December 14, 2026 08:00-16:00", 2, 1, 0);
count("C4 SBY DXB 14-Dec-26 08:00-16:00 tras un día con vuelo: 2 eventos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSBY DXB 14-Dec-26 08:00-16:00", 2, 1, 0);
count("C5 LV 14-Dec-26 tras un día con vuelo: 1 vuelo + 1 libre", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLV 14-Dec-26", 2, 1, 0);
count("C6 ZZZ 14-Dec-26 tras un día con vuelo: avisa, no se mueve ni se importa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nZZZ 14-Dec-26", 1, 1, 1);
count("C7 Duty 14-Dec-26 solo: 0 eventos + aviso (DUTY sin horas avisa por diseño)", "Duty 14-Dec-26", 0, 0, 1);
flight("C8 EK185 antes de su fecha: 1 vuelo (el número no es código)", "EK185 13-Dec-26 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13", 0);
flight("C9 Report antes de la fecha: 1 vuelo desde el report", "Report 06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50", "2026-12-13", 0);
count("C10 código en su propia línea NO se mueve al día siguiente (ciclo 34 B8)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLV\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2, 1);

// --- D: "Rest" como nota de la operación ---
flight("D1 Rest pelado tras el vuelo: 1 vuelo, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest", "04:15", "11:50", 0);
flight("D2 Rest 25:05 tras el vuelo: 1 vuelo, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 25:05", "04:15", "11:50", 0);
flight("D3 Rest 25h 05m tras el vuelo: 1 vuelo, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 25h 05m", "04:15", "11:50", 0);
flight("D4 Rest 1d 01:05 tras el vuelo: 1 vuelo, sin aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 1d 01:05", "04:15", "11:50", 0);
flight("D5 Rest 08:00-16:00 tras el vuelo: es un rango con horas y sigue avisando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRest 08:00-16:00", "04:15", "11:50", 1);
count("D6 Rest 08:00-16:00 solo: 1 evento con horas", "13-Dec-26 Rest 08:00-16:00", 1, 0, 0);
count("D7 REST solo: 1 evento (código real)", "13-Dec-26 REST", 1, 0, 0);
count("D8 XX + Rest 25:05 en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nRest 25:05", 1, 0, 0);
count("D9 XX + Crew rest 25:05 en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nCrew rest 25:05", 1, 0, 0);
count("D10 XX + Layover 25:05 en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nLayover 25:05", 1, 0, 0);
count("D11 XX + Turnaround 45 min en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nTurnaround 45 min", 1, 0, 0);
count("D12 XX + Briefing 06:45 en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nBriefing 06:45", 1, 0, 0);
count("D13 XX + Duty End 13:20 en líneas aparte: 1 evento, sin aviso", "13-Dec-26 XX\nDuty End 13:20", 1, 0, 0);
count("D14 XX + Hotel con dirección (IV): 1 evento, sin aviso falso de IV", "13-Dec-26 XX\nHotel: Melia Sky, Carrer de Pere IV 272", 1, 0, 0);
count("D15 Crew rest 25:05 solo: 1 evento (comportamiento establecido, no es bug)", "13-Dec-26 Crew rest 25:05", 1, 0, 0);
count("D16 Layover 25:05 solo: 1 evento (comportamiento establecido)", "13-Dec-26 Layover 25:05", 1, 0, 0);
count("D17 Turnaround 45 min solo: 1 evento (comportamiento establecido)", "13-Dec-26 Turnaround 45 min", 1, 0, 0);

// --- E: "+1" contradictorio al final de la llegada ---
flight("E1 +1 pelado al final: se importa ignorando el marcador (ciclo 46)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1", "04:15", "11:50", "2026-12-13", 0);
flight("E2 (+1) entre paréntesis: se importa, mismo día (control)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (+1)", "04:15", "11:50", "2026-12-13", 0);
flight("E3 Arr +1: se importa, mismo día (control)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Arr +1", "04:15", "11:50", "2026-12-13", 0);
flight("E4 EK186 con 01:00 +1: llegada real al día siguiente", "13-Dec-26 EK186 BCN 15:30 DXB 01:00 +1", "14:30", "21:00", "2026-12-13", 0);
legs("E5 dos patas con +1 al final: 2 vuelos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00 +1", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("E6 +1 con llegada real al día siguiente: 19:30Z→01:50Z", "13-Dec-26 EK185 DXB 23:30 BCN 02:50 +1", "19:30", "01:50", "2026-12-13", 0);

// --- F: controles (pines que no deben romperse) ---
// "AJA" pelado con horas SIGUE sin interpretarse: el ciclo 15 lo fijó
// así porque sin el dígito no se sabe si es el día 1 o el 2 del curso.
count("F1 AJA pelado con horas: avisa, no se inventa (pin ciclo 15)", "13-Dec-26 AJA 06:45-15:30", 0, 0, 1);
count("F2 Sign off solo: sin aviso, día sin asignación (pin ciclo 41 B8)", "13-Dec-26 Sign off 13:20", 0, 0, 0);
{
  const r = parseRoster("13-Dec-26 Sign off 13:20");
  check("F2b Sign off solo: queda como sin asignación", r.unassignedDays.length === 1, `unassigned=${r.unassignedDays.length}`);
}
// --- Diciembre 2026 (regresión) + .ics ---
{
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
  const f = fl(r);
  check("DICIEMBRE 2026: 24 eventos, 6 vuelos, 4 sin interpretar", r.events.length === 24 && f.length === 6 && r.unparsed.length === 4, `eventos=${r.events.length} vuelos=${f.length} unparsed=${r.unparsed.length}`);
  const e185 = f.find((x) => x.flightNum === "EK185");
  check("DICIEMBRE 2026: EK185 02:45Z→12:20Z", e185 && iso(e185.startUtc) === "02:45" && iso(e185.endUtc) === "12:20", e185 ? `${iso(e185.startUtc)}→${iso(e185.endUtc)}` : "sin EK185");
  const e186 = f.find((x) => x.flightNum === "EK186");
  check("DICIEMBRE 2026: EK186 13:25Z→21:30Z", e186 && iso(e186.startUtc) === "13:25" && iso(e186.endUtc) === "21:30", e186 ? `${iso(e186.startUtc)}→${iso(e186.endUtc)}` : "sin EK186");
}
{
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
  const ics = generateICS(r.events);
  check("ICS generado: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
}

console.log(failures === 0 ? `CICLO 46: TODAS LAS COMPROBACIONES PASAN (${total})` : `CICLO 46: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
