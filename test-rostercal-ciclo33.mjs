// Ciclo 33 — parser: verbos Depart/Arrive y Dep/Arr, coma tras año corto,
// día de semana completo, barras con año corto, ISO con espacio, segundos,
// hora con puntos y compacta, avión/report/Sign-on/Briefing tras el vuelo,
// líneas de operación tras el vuelo (Meal/Crew/Pax/Fuel/Registration/
// Captain/Weather/Delay code/Slot/Hotel sin hora), DUTY con rango, SBY
// cruzando medianoche, rangos XX/LV, llegada (+1), segunda pata sin fecha
// tras cabecera, doble barra y coma entre patas, tres patas, guion largo y
// flecha, ruta con guion largo, Layover con días; segunda vuelta: DUTY con
// y sin horas, Office Duty, Ground Duties, DUTY dos horas sueltas, SBY con
// una hora, AJA1 con/sin horas, CBT dos horas, Duty End, Report + Duty End,
// E-Gate, Boarding, Gate closes, Pushback, Takeoff, Arrival/Dep/Arr
// redundantes, Flight/Block time, Time Away, vuelo + standby en el mismo
// día (el código queda sin interpretar, cazado en el ciclo 33), vuelo + XX,
// cancelado + siguiente, RST/GND/LDO fuera a propósito, triple duplicado,
// mes mixto, cruce de año, hotel largo. Controles: OFF/TRG/SIM ya estaban
// en la tabla; el check-in antes de la salida ES el report (ciclo 18).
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
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function duty(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const e = r.events;
  const ok = e.length === 1 && iso(e[0].startUtc) === expStart && iso(e[0].endUtc) === expEnd;
  check(name, ok, `eventos=${e.length} ${e.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function count(name, text, nEvents, nFlights = null, nUnparsed = null) {
  const r = parseRoster(text);
  const ok = r.events.length === nEvents && (nFlights === null || fl(r).length === nFlights) && (nUnparsed === null || r.unparsed.length === nUnparsed);
  check(name, ok, `eventos=${r.events.length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")} unassigned=${r.unassignedDays.length}`);
}
function legs(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length}`);
}
function legs2(name, text, expTimes) {
  const r = parseRoster(text);
  const f = fl(r);
  const got = f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`);
  const ok = f.length === expTimes.length && expTimes.every((t, i) => got[i] === t);
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length}`);
}

// Verbos y abreviaturas de salida/llegada
flight("S1 Depart/Arrive", "13-Dec-26 EK185 Depart DXB 08:15 Arrive BCN 12:50", "04:15", "11:50");
flight("S2 Dep/Arr tras el vuelo", "13-Dec-26 EK185 DXB Dep 08:15 BCN Arr 12:50", "04:15", "11:50");
flight("S3 Departs/Arrives", "13-Dec-26 EK185 Departs DXB 08:15 Arrives BCN 12:50", "04:15", "11:50");
// Fechas
flight("S4 coma tras año corto", "13 Dec 26, 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
flight("S5 día de semana completo", "Sun 13 Dec 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S6 barras con año corto", "13/12/26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("S7 ISO con espacio", "2026-12-13 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
// Horas
flight("S8 segundos en la hora", "13-Dec-26 EK185 DXB 08:15:00 BCN 12:50:00", "04:15", "11:50");
flight("S9 hora con puntos", "13-Dec-26 EK185 DXB 08.15 BCN 12.50", "04:15", "11:50");
flight("S10 hora compacta 0815", "13-Dec-26 EK185 DXB 0815 BCN 1250", "04:15", "11:50");
// Report y datos tras el vuelo
flight("S11 avión tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 B777-300ER", "04:15", "11:50");
flight("S12 report tras el vuelo con pipe", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | Report 06:45", "02:45", "11:50");
flight("S13 Report time", "13-Dec-26 Report time 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("S14 Sign-on tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSign-on 06:45", "02:45", "11:50");
flight("S15 Briefing antes de la salida", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing 06:30", "02:30", "11:50");
// Líneas tras el vuelo que no deben mover nada
flight("S16 Meal 07:00 no es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Breakfast 07:00", "04:15", "11:50");
flight("S17 Crew 12 no rompe nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew: 12", "04:15", "11:50");
flight("S18 Pax 350", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPax: 350", "04:15", "11:50");
flight("S19 Fuel 45.2t", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFuel: 45.2t", "04:15", "11:50");
flight("S20 Registration A6-EGH", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRegistration A6-EGH", "04:15", "11:50");
flight("S21 Captain no rompe nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCaptain: A. Smith", "04:15", "11:50");
flight("S22 Weather CAVOK", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nWeather: CAVOK", "04:15", "11:50");
flight("S23 Delay code 43", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDelay code 43", "04:15", "11:50");
flight("S24 Slot 08:30 no es report ni fin", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSlot 08:30", "04:15", "11:50");
flight("S25 Hotel sin hora se ignora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky", "04:15", "11:50");
// Rangos y standby
duty("S26 Duty con rango", "13-Dec-26 DUTY 06:45-13:20", "02:45", "09:20");
count("S27 SBY cruzando medianoche", "13-Dec-26 SBY 20:00-08:00", 1, 0);
count("S28 rango XX 22-23 Dec", "22-23 Dec XX", 2, 0);
count("S29 rango LV con año", "LV 06-11 Dec 2026", 6, 0);
// Llegada con (+1)
flight("S30 llegada (+1)", "13-Dec-26 EK186 BCN 15:30 DXB 01:00 (+1)", "14:30", "21:00");
// Segunda pata sin fecha tras cabecera
legs("S31 segunda pata sin fecha tras cabecera", "Trip 6185 13-14 Dec 2026\n13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// Separadores entre patas
legs("S32 doble barra entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 // EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("S33 coma entre patas en la misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("S34 tres patas con fecha cada una", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00\n15-Dec-26 EK187 DXB 14:20 BCN 18:55", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00", "2026-12-15 10:20→17:55"]);
// Guiones y flechas
flight("S35 guion largo entre horas", "13-Dec-26 EK185 DXB 08:15 – BCN 12:50", "04:15", "11:50");
flight("S36 flecha tras la hora de salida", "13-Dec-26 EK185 DXB 08:15 → BCN 12:50", "04:15", "11:50");
flight("S37 ruta con guion largo", "13-Dec-26 EK185 DXB–BCN 08:15-12:50", "04:15", "11:50");
// Layover con días
flight("S38 Layover 1d 01:05", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 1d 01:05", "04:15", "11:50");

// DUTY con/sin horas
count("B1 DUTY 08:00 solo (sin fin: no interpretado, nunca libre)", "13-Dec-26 DUTY 08:00", 0, 0, 1);
count("B2 DUTY a secas (no interpretado, nunca libre)", "13-Dec-26 DUTY", 0, 0, 1);
duty("B3 Office Duty con rango", "13-Dec-26 Office Duty 08:00-16:00", "04:00", "12:00");
duty("B4 Ground Duties con rango", "13-Dec-26 Ground Duties 08:00-16:00", "04:00", "12:00");
duty("B5 DUTY dos horas sueltas", "13-Dec-26 DUTY 08:00 16:00", "04:00", "12:00");
count("B6 SBY con una sola hora (reserva día completo)", "13-Dec-26 SBY 08:00", 1, 0, 0);
duty("B7 AJA1 con rango", "13-Dec-26 AJA1 06:45-15:30", "02:45", "11:30");
count("B8 AJA1 sin horas (no interpretado)", "13-Dec-26 AJA1", 0, 0, 1);
duty("B9 CBT dos horas sueltas", "13-Dec-26 CBT 08:00 12:00", "04:00", "08:00");
// Líneas de operación tras el vuelo
flight("B10 Duty End tras el vuelo (sin report: empieza a la salida)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End 13:20", "04:15", "12:20");
flight("B11 Report + Duty End en líneas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45\nDuty End 13:20", "02:45", "12:20");
flight("B12 E-Gate tras el vuelo no es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 E-Gate 06:15", "04:15", "11:50");
flight("B13 E-Gate closes tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate closes 07:15", "04:15", "11:50");
flight("B14 Boarding 07:45 no mueve nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBoarding 07:45", "04:15", "11:50");
flight("B15 Gate closes 07:45 no mueve nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate closes 07:45", "04:15", "11:50");
flight("B16 Pushback 08:20 no mueve nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPushback 08:20", "04:15", "11:50");
flight("B17 Takeoff 08:25 no mueve nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTakeoff 08:25", "04:15", "11:50");
flight("B18 Arrival 12:50 redundante", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nArrival 12:50", "04:15", "11:50");
flight("B19 Dep/Arr redundantes", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDep 08:15 Arr 12:50", "04:15", "11:50");
flight("B20 Flight time 07:35", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFlight time 07:35", "04:15", "11:50");
flight("B21 Block time 07:35", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock time 07:35", "04:15", "11:50");
flight("B22 Time Away 03d 11h17 (regresión ciclo 18)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime Away 03d 11h17", "04:15", "11:50");
// Vuelo + duty en el mismo día
count("B23 vuelo + standby en el mismo día (el standby queda sin interpretar)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 08:00-16:00", 1, 1, 1);
count("B24 vuelo + XX el mismo día (el XX queda sin interpretar)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nXX", 1, 1, 1);
// Cancelado + vuelo que sigue
count("B25 cancelado + siguiente vuela", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 1, 1, 0);
// Códigos fuera a propósito
count("B26 RST sigue sin interpretarse", "13-Dec-26 RST", 0, 0, 1);
count("B27 GND sigue sin interpretarse", "13-Dec-26 GND", 0, 0, 1);
count("B28 LDO sigue sin interpretarse", "13-Dec-26 LDO", 0, 0, 1);
// Duplicados y cruce de año
count("B29 triple duplicado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", 1, 1, 0);
count("B30 mes mixto vuelo + XX + LV", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 XX\n15-Dec-26 LV", 3, 1, 0);
legs2("B31 cruce de año con dos vuelos", "31-Dec-26 EK187 DXB 14:20 BCN 18:55\n01-Jan-27 EK188 BCN 20:40 DXB 06:10", ["2026-12-31 10:20→17:55", "2027-01-01 19:40→02:10"]);
flight("B32 hotel largo tras el vuelo (regresión ciclo 18)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona 15:00", "04:15", "11:50");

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

console.log(failures === 0 ? "CICLO 33: TODAS LAS COMPROBACIONES PASAN" : `CICLO 33: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
