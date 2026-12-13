// Ciclo 32 — parser: aeropuertos y número en minúscula, año completo
// con guiones, coma tras el año, mes primero con coma y hora, "Check in"
// sin guion, a.m./p.m. con puntos, report antes del número, código de
// avión pelado, asiento, "operated by flydubai", fecha con puntos y año
// corto, líneas tras el vuelo (Layover/Turnaround/FDP/Aircraft/Duration/
// Crew rest/Gate/Pick up/Transfer/Bus/Per diem), SBY con base y horas,
// segunda pata con "Next:", dos vuelos con punto medio, cabecera Trip con
// rango de fechas, vuelo duplicado (ya se deduplicaba), horas de llegada
// a calzos (Chocks on / On blocks) que ya no alargan el evento, y horas
// revisadas tras el vuelo (ETD/ETA/Actual/New departure/Sched-Actual/
// Revised) que avisan de retraso sin cambiar las horas programadas.
// Controles: OFF/TRG/SIM ya estaban en la tabla; el check-in antes de la
// salida ES el report (ciclo 18); "Revised" a secas solo avisa si la hora
// no coincide con salida ni llegada.
import { parseRoster } from "./app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);
const day = (d) => d?.toISOString().slice(0, 10);
function flight(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd;
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function duty(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const e = r.events;
  const ok = e.length === 1 && iso(e[0].startUtc) === expStart && iso(e[0].endUtc) === expEnd;
  check(name, ok, `eventos=${e.length} ${e.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length}`);
}
function count(name, text, nEvents, nFlights = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} warnings=${r.warnings.length}`);
}
function legs(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

flight("P1 aeropuertos en minúscula", "13-Dec-26 EK185 dxb 08:15 bcn 12:50", "04:15", "11:50");
flight("P2 año completo con guiones", "13-Dec-2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P3 coma tras el año", "13 Dec 2026, 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("P4 mes primero con coma y hora", "Dec 13, 2026 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("P5 Check in sin guion", "13-Dec-26 Check in 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("P6 a.m./p.m. con puntos", "13-Dec-26 EK185 DXB 08:15 a.m. BCN 12:50 p.m.", "04:15", "11:50");
flight("P7 número en minúscula", "13-Dec-26 ek185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P8 report antes del número", "13-Dec-26 Report 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("P9 código de avión pelado antes del origen", "13-Dec-26 EK185 B77W DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P10 asiento tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Seat 12A", "04:15", "11:50");
flight("P11 operated by flydubai", "13-Dec-26 EK5213 operated by flydubai DXB 08:15 DMM 08:55", "04:15", "05:55");
flight("P12 fecha con puntos y año corto", "13.12.26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P13 Layover 25:05 tras el vuelo (no es fin de servicio)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05", "04:15", "11:50");
flight("P14 Layover 25h 05m tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover: 25h 05m", "04:15", "11:50");
flight("P15 Turnaround 45 min tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTurnaround 45 min", "04:15", "11:50");
flight("P16 FDP tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 10:30", "04:15", "11:50");
flight("P17 Aircraft: tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777-300ER", "04:15", "11:50");
flight("P18 Duration 7h 35m tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration: 7h 35m", "04:15", "11:50");
flight("P19 Crew rest tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 22:00-06:00", "04:15", "11:50");
flight("P20 Gate A12 tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate A12", "04:15", "11:50");
flight("P21 Pick up con espacio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick up 15:00", "04:15", "11:50");
flight("P22 Transfer to hotel 15:00", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransfer to hotel 15:00", "04:15", "11:50");
flight("P23 Bus to hotel 15:00", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus to hotel 15:00", "04:15", "11:50");
flight("P24 Per diem tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer diem USD 120", "04:15", "11:50");
duty("P25 SBY con base tras el rango", "13-Dec-26 SBY DXB 08:00-20:00", "04:00", "16:00");
duty("P26 SBY con rango y base delante", "13-Dec-26 SBY 08:00-20:00 DXB", "04:00", "16:00");
legs("P27 segunda pata con Next:", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext: EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P28 dos vuelos separados por punto medio", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 · 14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("P29 cabecera Trip con rango de fechas", "Trip 6215 30 Nov 2026 - 03 Dec 2026\n30-Nov-26 07:00 215 DXB 08:45 LAX 14:14\n02-Dec-26 14:35 216 LAX 16:03 DXB 20:02", ["2026-11-30 03:00→22:14", "2026-12-02 22:35→16:02"]);
count("P30 vuelo duplicado (misma línea dos veces)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", 1, 1);


// ---- Segunda vuelta: líneas tras el vuelo, revisiones y fechas ----
const F = "13-Dec-26 EK185 DXB 08:15 BCN 12:50";
flight("Q1 Check-in 06:45 tras el vuelo (ES el report, ciclo 18)", F + "\nCheck-in 06:45", "02:45", "11:50");
flight("Q2 Report: 06:45 con dos puntos tras el vuelo", F + "\nReport: 06:45", "02:45", "11:50");
flight("Q3 Dep 08:15 Arr 12:50 redundantes tras el vuelo", F + "\nDep 08:15 Arr 12:50", "04:15", "11:50");
flight("Q4 B777 pelado al final", F + " B777", "04:15", "11:50");
flight("Q5 A6-EQK pelado al final", F + " A6-EQK", "04:15", "11:50");
flight("Q6 Crew: tras el vuelo", F + "\nCrew: Capt Smith, FO Jones", "04:15", "11:50");
flight("Q7 Pax 350 tras el vuelo", F + "\nPax 350", "04:15", "11:50");
flight("Q8 Fuel 45.2t tras el vuelo", F + "\nFuel 45.2t", "04:15", "11:50");
flight("Q9 Last call 07:50 tras el vuelo", F + "\nLast call 07:50", "04:15", "11:50");
flight("Q10 Doors close 08:05 tras el vuelo", F + "\nDoors close 08:05", "04:15", "11:50");
flight("Q11 Pushback 08:15 tras el vuelo", F + "\nPushback 08:15", "04:15", "11:50");
flight("Q12 Takeoff 08:20 tras el vuelo", F + "\nTakeoff 08:20", "04:15", "11:50");
flight("Q13 Landing 12:45 tras el vuelo", F + "\nLanding 12:45", "04:15", "11:50");
flight("Q14 Touchdown 12:45 tras el vuelo", F + "\nTouchdown 12:45", "04:15", "11:50");
flight("Q15 Chocks on 12:55 tras el vuelo", F + "\nChocks on 12:55", "04:15", "11:50");
flight("Q16 On blocks 12:55 tras el vuelo", F + "\nOn blocks 12:55", "04:15", "11:50");
flight("Q17 Off blocks 08:15 tras el vuelo", F + "\nOff blocks 08:15", "04:15", "11:50");
flight("Q18 Block time 7:35 tras el vuelo", F + "\nBlock time 7:35", "04:15", "11:50");
flight("Q19 Flight time 07:35 tras el vuelo", F + "\nFlight time 07:35", "04:15", "11:50");
flight("Q20 Duty 10:35 (duración) tras el vuelo", F + "\nDuty 10:35", "04:15", "11:50");
flight("Q21 Total duty 10:35 tras el vuelo", F + "\nTotal duty 10:35", "04:15", "11:50");
flight("Q22 Layover 25h05 sin espacio ni dos puntos", F + "\nLayover 25h05", "04:15", "11:50");
flight("Q23 ETD 09:00 tras el vuelo (aviso de retraso, horas programadas)", F + "\nETD 09:00", "04:15", "11:50", (r) => r.warnings.some((w) => /retras/i.test(w)));
flight("Q24 ETA 13:30 tras el vuelo (aviso de retraso, horas programadas)", F + "\nETA 13:30", "04:15", "11:50", (r) => r.warnings.some((w) => /retras/i.test(w)));
flight("Q25 New departure 09:00 tras el vuelo (aviso)", F + "\nNew departure 09:00", "04:15", "11:50", (r) => r.warnings.some((w) => /retras/i.test(w)));
flight("Q26 Revised 09:00 tras el vuelo (aviso genérico)", F + "\nRevised 09:00", "04:15", "11:50", (r) => r.warnings.some((w) => /revisad/i.test(w)));
flight("Q27 Sched 08:15 Actual 09:00 (aviso)", F + "\nSched 08:15 Actual 09:00", "04:15", "11:50", (r) => r.warnings.some((w) => /retras/i.test(w)));
flight("Q28 Actual departure 09:00 (aviso)", F + "\nActual departure 09:00", "04:15", "11:50", (r) => r.warnings.some((w) => /retras/i.test(w)));
flight("Q29 Wheels up 08:20 tras el vuelo", F + "\nWheels up 08:20", "04:15", "11:50");
flight("Q30 ordinal + mes completo", "13th December 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("Q31 mes primero ordinal con coma", "December 13th, 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("Q32 fecha numérica año completo con slash", "13/12/2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
{
  const r = parseRoster("13-Dec-26 OFF");
  check("Q33 OFF ya es día libre (código en tabla)", r.events.length === 1 && r.events[0].category === "off" && r.events[0].isAllDay, `eventos=${r.events.length} ${r.events.map((e) => e.summary).join(",")}`);
}
{
  const r = parseRoster("13-Dec-26 TRG 08:00-16:00");
  check("Q34 TRG ya es formación con horas", r.events.length === 1 && r.events[0].category === "training" && iso(r.events[0].startUtc) === "04:00" && iso(r.events[0].endUtc) === "12:00", `eventos=${r.events.length}`);
}
{
  const r = parseRoster("13-Dec-26 SIM 08:00-16:00");
  check("Q35 SIM ya es simulador con horas", r.events.length === 1 && r.events[0].category === "training" && iso(r.events[0].startUtc) === "04:00" && iso(r.events[0].endUtc) === "12:00", `eventos=${r.events.length}`);
}
{
  const r = parseRoster("13-Dec-26 TRG");
  check("Q36 TRG sin horas: no se inventan, se avisa", r.events.length === 0 && r.unparsed.length === 1, `eventos=${r.events.length} unparsed=${r.unparsed.length}`);
}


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
  const { generateICS } = await import("./app.js");
  const r = parseRoster(readFileSync("./test-roster-dic2026.txt", "utf8"));
  const ics = generateICS(r.events);
  check("ICS generado: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
}

console.log(failures === 0 ? "CICLO 32: TODAS LAS COMPROBACIONES PASAN" : `CICLO 32: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
