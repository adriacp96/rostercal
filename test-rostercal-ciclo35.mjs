// Ciclo 35 — parser: flecha entre aeropuertos, horas entrelazadas sin
// flecha, número al final con y sin flecha, ruta entre paréntesis,
// EK185/13DEC (fecha pegada al número, también en minúsculas y en
// español), tres y cuatro patas con roll de salida al día siguiente
// (con report, duty end y cruce de mes/año), guarda anti-EK26 para la
// fecha pegada sin número (13DEC26 ya no inventa un vuelo EK26),
// número al final que cierra la ruta y no abre otra (el EK de la pata
// siguiente no se lo come la anterior), duplicado con report distinto,
// mismo número con llegada distinta (rueda al día siguiente,
// documentado), report sin etiqueta que no se lee como salida, P3 con
// Duty End etiquetado, P5 con barra y horas peladas, dos vuelos en una
// línea, rangos SBY y LV mes-primero, DO/SICK/RECURRENT, cabecera de mes
// con día pelado. Controles: diciembre 2026, .ics v3.45.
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
function flightDate(name, text, expDate, which = 0) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length > which && f[which].date === expDate;
  check(name, ok, `vuelos=${f.length} fecha=${f[which]?.date} unparsed=${r.unparsed.length}`);
}

// Flecha entre aeropuertos y horas entrelazadas
flight("P1 flecha entre aeropuertos", "13-Dec-26 EK185 DXB → BCN 08:15 12:50", "04:15", "11:50");
flight("P2 flecha entre horas", "13-Dec-26 EK185 DXB 08:15 → BCN 12:50", "04:15", "11:50");
flight("P3 horas entrelazadas sin flecha", "13-Dec-26 EK185 08:15 DXB 12:50 BCN", "04:15", "11:50");
flight("P4 número al final", "13-Dec-26 DXB 08:15 → BCN 12:50 EK185", "04:15", "11:50");
flight("P5 ruta entre paréntesis", "13-Dec-26 EK185 (DXB-BCN) 08:15-12:50", "04:15", "11:50");
flight("P6 fecha tras el rango", "EK185 DXB-BCN 08:15-12:50 13-Dec-26", "04:15", "11:50");
flight("P7 fecha en línea propia antes", "13-Dec-26\nEK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P8 fecha en línea propia después", "EK185 DXB 08:15 BCN 12:50\n13-Dec-26", "04:15", "11:50");

// Tabuladores
flight("P9 fila con tabuladores", "13-Dec-26\tEK185\tDXB\t08:15\tBCN\t12:50", "04:15", "11:50");
flight("P10 fecha en línea propia + tabuladores", "13-Dec-26\nEK185\tDXB\t08:15\tBCN\t12:50", "04:15", "11:50");

// Avión, hora de un dígito, sufijos de zona
flight("P11 avión entre paréntesis tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B777-300ER)", "04:15", "11:50");
flight("P12 hora de salida de un dígito", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50");
flight("P13 sufijo Z en las horas", "13-Dec-26 EK185 DXB 08:15Z BCN 12:50Z", "04:15", "11:50");
flight("P14 sufijo UTC en las horas", "13-Dec-26 EK185 DXB 08:15 UTC BCN 12:50 UTC", "04:15", "11:50");
flight("P15 sufijo GMT entre paréntesis", "13-Dec-26 EK185 DXB 08:15 (GMT+4) BCN 12:50 (GMT+1)", "04:15", "11:50");

// Dos vuelos en la misma línea
legs("P16 dos vuelos con coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50, EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P17 dos vuelos con barra", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 / EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P18 dos vuelos con punto y coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50; EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P19 dos vuelos sin separador", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P20 dos vuelos con fechas propias en la línea", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);

// Palabras entre patas
legs("P21 Layover entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P22 Overnight entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOvernight\nEK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
legs("P23 Return entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReturn EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);

// Rangos de códigos
count("P24 SBY con rango de fechas", "SBY 13-14 Dec 2026", 2, 0, 0);
count("P25 LV mes-primero con coma", "LV Dec 6-11, 2026", 6, 0, 0);
count("P26 LV mes-primero con guion largo", "Dec 6 – 11, 2026 LV", 6, 0, 0);
count("P27 LV días-mes con mes entero", "06-11 December 2026 LV", 6, 0, 0);
count("P28 DO a secas", "13-Dec-26 DO", 1, 0, 0);
count("P29 SICK a secas", "13-Dec-26 SICK", 1, 0, 0);

// Vuelo + líneas de operación
flight("P30 duración tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration 7h35", "04:15", "11:50");
flight("P31 avión tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: Boeing 777-300ER", "04:15", "11:50");
flight("P32 puerta tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGate A12", "04:15", "11:50");
flight("P33 crew rest tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 25:05", "04:15", "11:50");
flight("P34 número y aeropuertos en líneas separadas", "13-Dec-26\nFlight EK185\nDXB 08:15\nBCN 12:50", "04:15", "11:50");
flight("P35 EK185/13DEC", "EK185/13DEC DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P36 report tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport 06:45", "02:45", "11:50");

// Cabecera de mes con día pelado
flight("P37 cabecera de mes + día pelado", "December 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P38 cabecera de mes en español + día pelado", "Diciembre 2026\n13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");

// Tres patas con hueco en base
legs("P39 tres patas, hueco en DXB sin escala", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00"]);
count("P39b tres patas dan 4 eventos (3 vuelos + 1 escala)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", 4, 3, 0);

// RECURRENT con horas
(function () {
  const r = parseRoster("13-Dec-26 RECURRENT 08:00-16:00");
  const ok = r.events.length === 1 && iso(r.events[0].startUtc) === "04:00" && iso(r.events[0].endUtc) === "12:00";
  check("P40 RECURRENT con horas", ok, `eventos=${r.events.length} ${r.events.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length}`);
})();

// Roll con report y fin de servicio en la pata rodada
legs("B1 roll con report en la pata rodada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00 Report 04:30", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 00:30→17:00"]);
legs("B2 roll con duty end en la pata rodada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00 Duty End 12:30", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:30"]);
// Roll cruzando de mes y de año
legs("B3 roll cruzando de mes", "31-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", ["2026-12-31 04:15→11:50", "2026-12-31 14:30→21:00", "2027-01-01 02:00→17:00"]);
flightDate("B3b la pata rodada queda fechada el 1 de enero", "31-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00", "2027-01-01", 2);
// Duplicados
count("B4 duplicado con report distinto sigue siendo 1 evento", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45\nEK185 DXB 08:15 BCN 12:50", 1, 1, 0);
count("B5 mismo número y salida con llegada distinta: 2 vuelos el mismo día, sin roll (ciclo 45: el roll solo vale si la pata continúa desde donde llegó la anterior)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK185 DXB 08:15 BCN 13:00", 2, 2, 0);
// Guarda EK26
count("B6 multi-pata sin número con fecha pegada no crea EK26", "13DEC26 DXB 08:15 BCN 12:50 15:30 DXB 01:00", 0, 0, 1);
flight("B7 EK185/13DEC en minúsculas", "ek185/13dec dxb 08:15 bcn 12:50", "04:15", "11:50");
flight("B8 EK185/13-dic-26 en español", "EK185/13-dic-26 DXB 08:15 BCN 12:50", "04:15", "11:50");
// Guardas del P3
count("B9 report sin etiqueta tras el número no se lee como salida", "13-Dec-26 EK185 06:45 DXB 08:15 BCN 12:50", 0, 0, 1);
legs("B10 P3 con Duty End etiquetado tras el destino", "13-Dec-26 EK185 08:15 DXB 12:50 BCN Duty End 13:20", ["2026-12-13 04:15→12:20"]);
// P4 en dos patas y P5 con variantes
legs("B11 P4 en dos patas", "13-Dec-26 DXB 08:15 - BCN 12:50 EK185 BCN 15:30 - DXB 01:00 EK186", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("B12 P5 con barra y horas peladas", "13-Dec-26 EK185 (DXB / BCN) 08:15 12:50", "04:15", "11:50");
// Viaje de 4 patas con roll: 4 vuelos + 2 escalas
legs("B13 cuatro patas con roll", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00\nEK188 MCO 20:20 DXB 19:10", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00", "2026-12-14 02:00→17:00", "2026-12-15 01:20→15:10"]);
count("B13b cuatro patas dan 6 eventos (4 vuelos + 2 escalas)", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00\nEK187 DXB 06:00 MCO 12:00\nEK188 MCO 20:20 DXB 19:10", 6, 4, 0);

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

console.log(failures === 0 ? "CICLO 35: TODAS LAS COMPROBACIONES PASAN" : `CICLO 35: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
