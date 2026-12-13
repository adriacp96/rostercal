// Ciclo 38 — parser: fecha ordinal ("13th Dec 2026", "Dec 13th,
// 2026"), patas separadas por pipe/punto y coma, ida y vuelta sin
// separador entre los rangos ("EK185/186 DXB-BCN 08:15-12:50 15:30-01:00"),
// segunda pata horas primero con el destino al final (forma E:
// "15:30 BCN 01:00 DXB") que ya no se importa como vuelo falso BCN→BCN,
// ruta con guion con la segunda pata detrás, standby con base, líneas de
// operación tras el vuelo. Controles: diciembre 2026, .ics v3.45.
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
function flight(name, text, expStart, expEnd, expDate, expUnparsed) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd && (!expDate || f[0].date === expDate) && (expUnparsed === undefined || r.unparsed.length === expUnparsed);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function standby(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const s = r.events.filter((e) => e.kind === "standby");
  const ok = s.length === 1 && iso(s[0].startUtc) === expStart && iso(s[0].endUtc) === expEnd;
  check(name, ok, `standby=${s.length} ${s.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)}`).join(", ")} eventos=${r.events.length} unparsed=${r.unparsed.length}`);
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
  check(name, ok, `vuelos=${f.length} [${got.join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

// --- Formatos nuevos ---
flight("P1 fecha ordinal día-mes", "13th Dec 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P2 fecha ordinal mes primero con coma", "Dec 13th, 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P3 prosa con día de semana y ciudades entre paréntesis", "Sunday 13 December 2026, flight EK185 departs Dubai (DXB) at 08:15 and arrives Barcelona (BCN) at 12:50", "04:15", "11:50", "2026-12-13");
legs("P4 dos patas separadas por pipe", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P5 dos patas separadas por punto y coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50; EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P6 ida y vuelta sin separador entre los rangos de horas", "13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("P7 segunda pata horas primero, destino tras la segunda hora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB", "04:15", "11:50", undefined, 1);
flight("P8 segunda pata aeropuertos primero en su línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBCN 15:30 DXB 01:00", "04:15", "11:50", undefined, 1);
flight("P9 STD/STA entre paréntesis tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (STD 08:15 STA 12:50)", "04:15", "11:50", undefined, 0);
flight("P10 hrs tras cada hora", "13-Dec-26 EK185 DXB 08:15 hrs BCN 12:50 hrs", "04:15", "11:50");
flight("P11 fecha numérica con puntos y año corto", "13.12.26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P12 fecha numérica con barras y año completo", "13/12/2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-12-13");
flight("P13 report etiquetado antes del número", "13-Dec-26 06:45 Report EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
count("P14 prosa con ciudades: no se inventa la ruta (diseño ciclo 20), avisa", "Flight EK185 — Dubai to Barcelona — 13 Dec 2026 — Dep 08:15 Arr 12:50", 0, 0, 1);
standby("P15 standby con base antes de las horas", "13-Dec-26 SBY DXB 06:00-18:00", "02:00", "14:00");
standby("P16 standby con base tras las horas", "13-Dec-26 SBY 06:00-18:00 DXB", "02:00", "14:00");

// --- Líneas de operación tras el vuelo (no deben mover nada ni avisar) ---
flight("P17 línea de puerta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate A12", "04:15", "11:50", undefined, 0);
flight("P18 línea de meteo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nWeather: Clear", "04:15", "11:50", undefined, 0);
flight("P19 línea de combustible", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFuel: 45.2T", "04:15", "11:50", undefined, 0);
flight("P20 línea de pasajeros", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPax: 320", "04:15", "11:50", undefined, 0);
flight("P21 línea de tripulación", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew: 12", "04:15", "11:50", undefined, 0);
flight("P22 línea de slot", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSlot: 08:30", "04:15", "11:50", undefined, 0);
flight("P23 línea de código de retraso", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDelay code: WX", "04:15", "11:50", undefined, 0);
flight("P24 matrícula con etiqueta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nRegistration: A6-EQK", "04:15", "11:50", undefined, 0);
flight("P25 capitán", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCaptain: J. Smith", "04:15", "11:50", undefined, 0);
flight("P26 check-in tras el vuelo es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 06:45", "02:45", "11:50", undefined, 0);
flight("P27 report tras el vuelo es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45", "02:45", "11:50", undefined, 0);
flight("P28 duty end tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20", "04:15", "12:20", undefined, 0);
flight("P29 E-Gate tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate 06:15", "04:15", "11:50", undefined, 0);
flight("P30 boarding tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBoarding 07:45", "04:15", "11:50", undefined, 0);
flight("P31 takeoff tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTakeoff 08:30", "04:15", "11:50", undefined, 0);
flight("P32 landing tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLanding 12:45", "04:15", "11:50", undefined, 0);
flight("P33 FDP tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nFDP 11:35", "04:15", "11:50", undefined, 0);
flight("P34 crew rest tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 25:05", "04:15", "11:50", undefined, 0);
flight("P35 per diem tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer diem USD 120", "04:15", "11:50", undefined, 0);
flight("P36 cena tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeal: Dinner 19:00", "04:15", "11:50", undefined, 0);
flight("P37 transporte tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTransport: Bus 14:00", "04:15", "11:50", undefined, 0);
flight("P38 pick up tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPick up 14:00", "04:15", "11:50", undefined, 0);
flight("P39 avión con etiqueta", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: Boeing 777-300ER", "04:15", "11:50", undefined, 0);
flight("P40 asiento tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nSeat 12A", "04:15", "11:50", undefined, 0);

// --- Viajes de varias patas y días ---
count("P41 vuelo y día libre al día siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 XX", 2, 1, 0);
legs("P42 escala entre patas en su línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover BCN 25h05\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P43 turnaround entre patas en su línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTurnaround 45 min\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P44 hotel sin etiqueta entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
count("P45 tres días: vuelo, vuelta y libre", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\n15-Dec-26 XX", 4, 2, 0);
legs("P46 Next leg: antes de la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext leg: EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P47 Leg 2: antes de la segunda pata", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLeg 2: EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P48 tres patas fechadas, la tercera rueda al día siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 02:00 MCO 08:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-13 22:00→13:00"]);
count("P49 AL es vacaciones anuales", "AL 06-11 Dec 2026", 6, 0, 0);
count("P50 DO es día libre", "13-Dec-26 DO", 1, 0, 0);
count("P51 sin fecha no inventa nada", "EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", 0, 0, 1);
legs("P52 tres patas: 3 vuelos + 1 turnaround", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"]);

function twoFlightsOneUnparsed(name, text) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 2 && r.unparsed.length === 1;
  check(name, ok, `vuelos=${f.length} [${f.map((x) => `${day(x.startUtc)} ${iso(x.startUtc)}→${iso(x.endUtc)} ${x.origin}→${x.destination}`).join(" | ")}] eventos=${r.events.length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}
function noFakeBCN(name, text) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = !f.some((x) => x.origin === x.destination);
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${x.origin}→${x.destination}`).join(", ")}`);
}
// Forma E
flight("B1 forma E en la misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 BCN 01:00 DXB", "04:15", "11:50", undefined, 1);
flight("B2 forma E desde otro aeropuerto avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 JFK DXB 01:00", "04:15", "11:50", undefined, 1);
flight("B3 forma E en minúsculas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 bcn 01:00 dxb", "04:15", "11:50", undefined, 1);
flight("B4 duración + destino + fin de servicio + base NO es forma E", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n07:35 BCN 13:20 DXB", "04:15", "12:20", undefined, 0);
legs("B5 forma E con número al final ya se importa (ciclo 39: el número sí venía)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"], 0);
flight("B6 forma D sigue avisando (control ciclo 37)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN DXB 01:00", "04:15", "11:50", undefined, 1);
flight("B7 forma C sigue avisando (control ciclo 31)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBCN 15:30 DXB 01:00", "04:15", "11:50", undefined, 1);
twoFlightsOneUnparsed("B8 tercera pata horas primero también avisa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\n02:00 DXB 08:00 MCO");

// Ida y vuelta sin separador
legs("B9 ida y vuelta con barra sigue (control ciclo 20)", "13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("B10 ida y vuelta con guion entre números y sin barra", "13-Dec-26 EK185-186 DXB-BCN 08:15-12:50 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("B11 ida y vuelta sin barra con report delante", "13-Dec-26 Report 06:45 EK185/186 DXB-BCN 08:15-12:50 15:30-01:00", ["2026-12-13 02:45→11:50", "2026-12-13 14:30→21:00"]);
legs("B12 ida y vuelta sin barra con duty end en la vuelta", "13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 15:30-01:00 Duty End 01:30", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:30"]);

// Multi-pata legítimo sigue funcionando
legs("B13 multi-pata con escala en una línea (control ciclo 8)", "13-Dec-26 EK001 DXB 08:00 LHR 12:00 13:00 JFK 15:00", ["2026-12-13 04:00→12:00", "2026-12-13 13:00→20:00"]);
legs("B14 segunda pata con salida en la misma línea (control ciclo 31)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("B15 multi-pata con guion en la ruta", "13-Dec-26 EK185 DXB-BCN 08:15-12:50 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);

// Controles: el vuelo falso BCN→BCN no existe en ningún caso
noFakeBCN("B16 sin vuelo origen=destino en forma E", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB");
noFakeBCN("B17 sin vuelo origen=destino en forma E misma línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 15:30 BCN 01:00 DXB");
noFakeBCN("B18 sin vuelo origen=destino con número al final", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n15:30 BCN 01:00 DXB EK186");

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

console.log(failures === 0 ? "CICLO 38: TODAS LAS COMPROBACIONES PASAN" : `CICLO 38: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
