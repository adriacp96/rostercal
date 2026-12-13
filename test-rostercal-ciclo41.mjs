// Ciclo 41 — parser: escala intermedia ("via": "EK185 DXB via AUH BCN
// 08:15 12:50", también con ruta con guion y con dos escalas); "Sign
// off"/"Off duty" ya no se leen como el código OFF de día libre (un
// "Sign off" solo creaba un día libre entero); duty partido ("Split duty
// 08:00-12:00 14:00-18:00" crea dos eventos, el segundo al día siguiente
// si cruza la medianoche); códigos nuevos OFFICE, GS ("Ground School"
// deletreado), SEP (con guarda: "13 SEP 08:00" sigue siendo el 13 de
// septiembre) y BRIEFING (con horas crea el evento; sin horas avisa en
// vez de caer en "sin asignación"); "Delayed to" con dos horas sueltas
// se lee como fin de servicio posicional (regla del ciclo 3) y avisa.
// Controles: diciembre 2026, .ics v3.45.
import { parseRoster, generateICS } from "./app.js";
import { EVENT_CODES } from "./event_codes.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);
function flight(name, text, expStart, expEnd, expDate, expUnparsed, expCancelled = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed) && (expCancelled === null || r.cancelled.length === expCancelled);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} cancelados=${r.cancelled.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes, expUnparsed = null, expCancelled = null) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed) && (expCancelled === null || r.cancelled.length === expCancelled);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} cancelados=${r.cancelled.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function duties(name, text, expTimes, expUnparsed = null) {
  const r = parseRoster(text);
  const got = r.events.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = r.events.length === expTimes.length && expTimes.every((t, i) => got[i] === t) && (expUnparsed === null || r.unparsed.length === expUnparsed);
  check(name, ok, `eventos=${r.events.length} [${got.join(" | ")}] unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function cancelled(name, text, nCancelled = 1) {
  const r = parseRoster(text);
  const ok = fl(r).length === 0 && r.cancelled.length === nCancelled;
  check(name, ok, `vuelos=${fl(r).length} cancelados=${r.cancelled.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function warned(name, text, nWarn) {
  const r = parseRoster(text);
  check(name, r.warnings.length === nWarn, `warnings=${r.warnings.length} ${r.warnings.join("; ")}`);
}

// --- A: escala intermedia ("via") ---
flight("A1 via con espacios", "13-Dec-26 EK185 DXB via AUH BCN 08:15 12:50", "04:15", "11:50", undefined, 0);
flight("A2 via minúsculas", "13-Dec-26 EK185 DXB via AUH BCN 08:15 12:50", "04:15", "11:50", undefined, 0);
flight("A3 via con ruta con guion", "13-Dec-26 EK185 DXB-BCN via AUH 08:15-12:50", "04:15", "11:50", undefined, 0);
flight("A4 via con horas con guion", "13-Dec-26 EK185 DXB via AUH BCN 08:15-12:50", "04:15", "11:50", undefined, 0);
flight("A5 via con dos escalas", "13-Dec-26 EK185 DXB via AUH via DOH BCN 08:15 12:50", "04:15", "11:50", undefined, 0);
flight("A6 via tras la llegada (control: ya se ignoraba)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 via AUH", "04:15", "11:50", undefined, 0);
count("A7 via con escala no tabulada: 0 eventos, 1 aviso", "13-Dec-26 EK185 DXB via ZZZ BCN 08:15 12:50", 0, 0, 1);
flight("A8 via con report", "13-Dec-26 EK185 DXB via AUH BCN 08:15 12:50 Report 06:45", "02:45", "11:50", undefined, 0);
legs("A9 via + segunda pata numerada", "13-Dec-26 EK185 DXB via AUH BCN 08:15 12:50 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("A10 via con número con letra", "13-Dec-26 EK185A DXB via AUH BCN 08:15 12:50", "04:15", "11:50", undefined, 0);

// --- B: "Sign off" / "Off duty" no son el código OFF ---
flight("B1 sign on/off tras el vuelo: sin aviso OFF", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign on 06:45 Sign off 13:20", "02:45", "12:20", undefined, 0);
flight("B2 off duty tras el vuelo: sin aviso, fin de servicio 13:20", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOff duty 13:20", "04:15", "12:20", undefined, 0);
flight("B3 sign-off con guion tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign-off 13:20", "04:15", "12:20", undefined, 0);
flight("B4 off blocks tras el vuelo (control)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOff blocks 13:20", "04:15", "11:50", undefined, 0);
count("B5 OFF pelado tras el vuelo (control: sigue avisando)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOFF", 1, 1, 1);
count("B6 Time off tras el vuelo (control: sigue avisando)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime off", 1, 1, 1);
count("B7 OFF solo en el día (control: día libre)", "13-Dec-26 OFF", 1, 0, 0);
{
  const r = parseRoster("13-Dec-26 Sign off 13:20");
  check("B8 sign off solo: sin día libre falso, sin aviso, día sin asignación", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 1, `eventos=${r.events.length} unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
}
{
  const r = parseRoster("13-Dec-26 Sign on 06:45");
  check("B9 sign on solo: sin día libre falso, día sin asignación", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 1, `eventos=${r.events.length} unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
}
count("B10 off duty solo: avisa como DUTY sin horas, no es libre", "13-Dec-26 Off duty", 0, 0, 1);
count("B11 off duty con hora solo: avisa como DUTY sin horas", "13-Dec-26 Off duty 13:20", 0, 0, 1);
count("B12 sign off + standby tras el vuelo: avisa del standby", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign off 13:20\nStandby 08:00-16:00", 1, 1, 1);

// --- C: duty partido ---
duties("C1 split duty: dos bloques", "13-Dec-26 Split duty 08:00-12:00 14:00-18:00", ["2026-12-13 04:00→08:00", "2026-12-13 10:00→14:00"], 0);
duties("C2 split pelado: dos bloques", "13-Dec-26 Split 08:00-12:00 14:00-18:00", ["2026-12-13 04:00→08:00", "2026-12-13 10:00→14:00"], 0);
duties("C3 split duty con barra: dos bloques", "13-Dec-26 Split duty 08:00-12:00 / 14:00-18:00", ["2026-12-13 04:00→08:00", "2026-12-13 10:00→14:00"], 0);
duties("C4 split duty nocturno: el 2º bloque es al día siguiente", "13-Dec-26 Split duty 20:00-23:00 01:00-04:00", ["2026-12-13 16:00→19:00", "2026-12-13 21:00→00:00"], 0);
duties("C5 split con SBY: dos bloques de reserva", "13-Dec-26 Split SBY 08:00-12:00 14:00-18:00", ["2026-12-13 04:00→08:00", "2026-12-13 10:00→14:00"], 0);
duties("C6 split duty con un solo rango: un evento", "13-Dec-26 Split duty 08:00-12:00", ["2026-12-13 04:00→08:00"], 0);
duties("C7 SBY con dos rangos sin la palabra split (control: solo el 1º)", "13-Dec-26 SBY 08:00-12:00 14:00-18:00", ["2026-12-13 04:00→08:00"], 0);
duties("C8 DUTY con dos rangos sin split (control: solo el 1º)", "13-Dec-26 DUTY 08:00-12:00 14:00-18:00", ["2026-12-13 04:00→08:00"], 0);
{
  const r = parseRoster("13-Dec-26 Split duty 08:00-12:00 14:00-18:00");
  check("C9 split duty: títulos 1ª y 2ª parte", r.events.length === 2 && r.events[0].summary.includes("1ª parte") && r.events[1].summary.includes("2ª parte"), r.events.map((e) => e.summary).join(" | "));
}

// --- D: códigos nuevos ---
duties("D1 Office con horas", "13-Dec-26 Office 09:00-17:00", ["2026-12-13 05:00→13:00"], 0);
duties("D2 Office duty con horas", "13-Dec-26 Office duty 09:00-17:00", ["2026-12-13 05:00→13:00"], 0);
duties("D3 GS con horas", "13-Dec-26 GS 08:00-16:00", ["2026-12-13 04:00→12:00"], 0);
duties("D4 Ground School deletreado", "13-Dec-26 Ground School 08:00-16:00", ["2026-12-13 04:00→12:00"], 0);
duties("D5 G/S con horas", "13-Dec-26 G/S 08:00-16:00", ["2026-12-13 04:00→12:00"], 0);
duties("D6 SEP con horas tras fecha completa", "13-Dec-26 SEP 08:00-12:00", ["2026-12-13 04:00→08:00"], 0);
duties("D7 SEP con fecha con guiones", "13-Sep-26 SEP 08:00-12:00", ["2026-09-13 04:00→08:00"], 0);
duties("D8 SEP con fecha mes-primero delante", "Dec 13 2026 SEP 08:00-12:00", ["2026-12-13 04:00→08:00"], 0);
count("D9 SEP mes día-primero (control: fecha 13 sep, 1 aviso)", "13 Sep 08:00-12:00", 0, 0, 1);
count("D10 SEP mes-primero (control: fecha 13 sep, 1 aviso)", "Sep 13 08:00-12:00", 0, 0, 1);
{
  const r = parseRoster("13-Dec-26 SEP");
  check("D11 SEP sin horas tras fecha: sin asignación, no libre ni aviso", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 1, `eventos=${r.events.length} unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
}
count("D12 Briefing solo con una hora: avisa, no inventa horas", "13-Dec-26 Briefing 06:45", 0, 0, 1);
duties("D13 Briefing con rango", "13-Dec-26 Briefing 06:45-07:15", ["2026-12-13 02:45→03:15"], 0);
flight("D14 Briefing antes del vuelo: es el report, sin aviso", "13-Dec-26 Briefing 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50", undefined, 0);
flight("D15 Briefing en línea antes del vuelo: sin aviso", "13-Dec-26 Briefing 06:45\nEK185 DXB 08:15 BCN 12:50", "02:45", "11:50", undefined, 0);
count("D16 ADM sin registrar (control: sigue avisando)", "13-Dec-26 ADM 09:00-17:00", 0, 0, 1);
count("D17 GRD sin registrar (control: sigue avisando)", "13-Dec-26 GRD 08:00-16:00", 0, 0, 1);
count("D18 GD sin registrar (control: sigue avisando)", "13-Dec-26 GD 08:00-16:00", 0, 0, 1);
count("D19 MED (control: sigue como parece-un-vuelo, decisión ciclos 9 y 12)", "13-Dec-26 MED 10:00-11:00", 0, 0, 1);
{
  const r = parseRoster("13-Dec-26 Office 09:00-17:00");
  check("D20 Office: título Duty en oficina", r.events.length === 1 && r.events[0].summary.includes("Duty en oficina"), r.events.map((e) => e.summary).join(" | "));
}
{
  const r = parseRoster("13-Dec-26 SEP 08:00-12:00");
  check("D21 SEP: título Formación SEP, categoría training", r.events.length === 1 && r.events[0].category === "training" && r.events[0].summary.includes("Formación SEP"), r.events.map((e) => e.summary).join(" | "));
}

// --- E: retrasos ("Delayed to") ---
flight("E1 Delayed to con dos horas sueltas: fin de servicio posicional + aviso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15 / 13:50", "04:15", "12:50", undefined, 0);
warned("E2 Delayed to con dos horas: avisa de retraso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15 / 13:50", 1);
flight("E3 Delayed to con guion: horas programadas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15-13:50", "04:15", "11:50", undefined, 0);
warned("E4 Delayed to con guion: avisa de retraso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15-13:50", 1);
flight("E5 Delayed to con una hora: horas programadas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15", "04:15", "11:50", undefined, 0);
warned("E6 Delayed to con una hora: avisa de retraso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed to 09:15", 1);
flight("E7 Delayed 1h: horas programadas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Delayed 1h", "04:15", "11:50", undefined, 0);
flight("E8 Retrasado a las 09:15: horas programadas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Retrasado a las 09:15", "04:15", "11:50", undefined, 0);
flight("E9 dos horas sueltas tras la llegada sin Delayed: fin de servicio posicional", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 09:15 / 13:50", "04:15", "12:50", undefined, 0);

// --- F: controles que ya funcionaban ---
legs("F1 EK185/186 con barra", "13-Dec-26 EK185 / 186 DXB-BCN 08:15-12:50 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
legs("F2 dos patas numeradas en una línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
duties("F3 Standby deletreado", "13-Dec-26 Standby 06:00-18:00 DXB", ["2026-12-13 02:00→14:00"], 0);
duties("F4 RSV con horas", "13-Dec-26 RSV 06:00-18:00", ["2026-12-13 02:00→14:00"], 0);
duties("F5 SIM con horas", "13-Dec-26 SIM 08:00-12:00", ["2026-12-13 04:00→08:00"], 0);
duties("F6 Training con horas", "13-Dec-26 Training 08:00-16:00", ["2026-12-13 04:00→12:00"], 0);
duties("F7 CRM con horas", "13-Dec-26 CRM 09:00-13:00", ["2026-12-13 05:00→09:00"], 0);
cancelled("F8 Cancelled", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Cancelled");
cancelled("F9 CNX", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CNX");
flight("F10 vuelo nocturno con roll", "13-Dec-26 EK185 DXB 23:15 BCN 03:50", "19:15", "02:50", undefined, 0);
count("F11 tres patas numeradas: 4 eventos, 3 vuelos (sin turnaround en base)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00 EK187 DXB 03:00 JFK 09:00", 4, 3, 0);
check("F12 tabla: 117 códigos (SEP, GS, OFFICE, SPLIT y BRIEFING dentro)", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);

// ---- Regresión diciembre 2026 + .ics ----
{
  const text = readFileSync("./test-roster-dic2026.txt", "utf8");
  const r = parseRoster(text);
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

console.log(failures === 0 ? "CICLO 41: TODAS LAS COMPROBACIONES PASAN" : `CICLO 41: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
