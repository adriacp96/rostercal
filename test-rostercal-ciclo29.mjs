// Ciclo 29 — parser: gerundios Departing/Arriving, flecha entre
// horas y número+fecha+ruta con guion+dos horas peladas. Los tres se
// perdían enteros (reproducidos en la sonda antes de arreglarlos). La
// sonda también fijó dos controles: la vuelta sin fecha en la misma
// línea genera su turnaround (2 vuelos + 1 turnaround, no 2 eventos) y
// LLV es libre (noviembre 2026 real: LLV 1–2 nov, como LV).
import { parseRoster } from "./app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const ev = (r) => r.events;
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const iso = (d) => d?.toISOString().slice(11, 16);

function flight(name, text, expStart, expEnd) {
  const r = parseRoster(text);
  const f = fl(r);
  const ok = f.length === 1 && iso(f[0].startUtc) === expStart && iso(f[0].endUtc) === expEnd;
  check(name, ok, `vuelos=${f.length} ${f.map((x) => `${iso(x.startUtc)}→${iso(x.endUtc)}`).join(",")} unparsed=${r.unparsed.length}`);
}
function count(name, text, nEvents, nFlights = null) {
  const r = parseRoster(text);
  const ok = ev(r).length === nEvents && (nFlights === null || fl(r).length === nFlights);
  check(name, ok, `eventos=${ev(r).length} vuelos=${fl(r).length} unparsed=${r.unparsed.length} ${r.unparsed.map((u) => u.reason).join("; ")}`);
}

// --- Formas de fecha y de número ---
flight("P1 weekday con coma: Sat, 13 Dec 2026", "Sat, 13 Dec 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P2 fecha con weekday entre paréntesis", "13 Dec 2026 (Sat) EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P3 Flight No. 185", "Flight No. 185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
flight("P4 EK con espacio: EK 185", "EK 185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
flight("P5 Flight EK185", "Flight EK185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
flight("P6 fecha numérica año 4 cifras", "13/12/2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P7 ISO con barras", "2026/12/13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P8 fecha con dos puntos", "13-Dec-26: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P9 mes primero con año", "Dec 13 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P10 mes completo", "13 December 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("P11 horas de 4 cifras sin dos puntos", "13-Dec-26 EK185 DXB 0815 BCN 1250", "04:15", "11:50");
flight("P12 hora de un dígito", "13-Dec-26 EK185 DXB 8:15 BCN 12:50", "04:15", "11:50");

// --- Etiquetas y texto de confirmación ---
flight("P13 Report at", "13-Dec-26 Report at 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("P14 Report time con dos puntos", "13-Dec-26 Report time: 06:45 EK185 DXB 08:15 BCN 12:50", "02:45", "11:50");
flight("P15 Duty End con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End: 13:20", "04:15", "12:20");
flight("P16 Departing/Arriving", "13-Dec-26 Departing 08:15 DXB Arriving 12:50 BCN EK185", "04:15", "11:50");
flight("P17 horas con puntos", "13-Dec-26 EK185 DXB 08.15 BCN 12.50", "04:15", "11:50");
flight("P18 hrs pegado", "13-Dec-26 EK185 DXB 08:15hrs BCN 12:50hrs", "04:15", "11:50");
flight("P19 flecha con espacios", "13-Dec-26 EK185 DXB 08:15 → BCN 12:50", "04:15", "11:50");
flight("P20 flecha entre horas", "13-Dec-26 EK185 DXB 08:15→12:50 BCN", "04:15", "11:50");
flight("P21 pipes", "EK185 | DXB | 08:15 | BCN | 12:50 | 13-Dec-26", "04:15", "11:50");
flight("P22 comas", "EK185, DXB, 08:15, BCN, 12:50, 13-Dec-26", "04:15", "11:50");
flight("P23 ruta con guion y espacios", "13-Dec-26 EK185 DXB 08:15 - BCN 12:50", "04:15", "11:50");
flight("P24 número, fecha, ruta con guion, dos horas peladas", "EK185 13-Dec-26 DXB-BCN 08:15 12:50", "04:15", "11:50");
flight("P25 duración entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (Duration 07:35)", "04:15", "11:50");
flight("P26 Block time con dos puntos", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Block time: 07:35", "04:15", "11:50");
flight("P27 Duration 7h 35m", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duration: 7h 35m", "04:15", "11:50");
flight("P28 Flight time", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Flight time 07:35", "04:15", "11:50");
flight("P29 E-Gate detrás del vuelo no es report", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 E-Gate 06:15", "04:15", "11:50");
flight("P30 Layover 25:05 no alarga el evento", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Layover 25:05", "04:15", "11:50");
flight("P31 avión en línea aparte no rompe nada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAircraft: B777-300ER", "04:15", "11:50");

// --- Varios vuelos y códigos ---
count("P32 ida y vuelta dos días: 2 vuelos + layover", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", 3, 2);
count("P33 vuelta sin fecha en la misma línea: 2 vuelos + turnaround", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", 3, 2);
count("P34 OFF es día libre", "13-Dec-26 OFF", 1, 0);
count("P35 RDO es día libre", "13-Dec-26 RDO", 1, 0);
count("P36 GDO es día libre", "13-Dec-26 GDO", 1, 0);
count("P37 DO es día libre", "13-Dec-26 DO", 1, 0);
count("P38 AL es libre", "13-Dec-26 AL", 1, 0);
count("P39 ANL es libre", "13-Dec-26 ANL", 1, 0);
count("P40 SIC es libre", "13-Dec-26 SIC", 1, 0);
count("P41 VAC es libre", "13-Dec-26 VAC", 1, 0);
count("P42 TOIL es libre", "13-Dec-26 TOIL", 1, 0);
count("P43 RECURRENT sin horas no inventa horas", "13-Dec-26 RECURRENT", 0, 0);
count("P44 MAT no se interpreta a propósito", "13-Dec-26 MAT", 0, 0);
count("P45 RST no se interpreta a propósito", "13-Dec-26 RST", 0, 0);
count("P46 NPA no genera evento", "13-Dec-26 NPA", 0, 0);
count("P47 LLV es libre (noviembre 2026 real: LLV 1–2 nov)", "13-Dec-26 LLV", 1, 0);
count("P48 vuelo sin llegada no se importa", "13-Dec-26 EK185 DXB 08:15 BCN", 0, 0);
count("P49 vuelo + XX al día siguiente", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 XX", 2, 1);
count("P50 cancelado no se importa", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED", 0, 0);
count("P51 AJA1 con rango", "13-Dec-26 AJA1 06:45-15:30", 1, 0);
count("P52 SBY con guion y espacios", "13-Dec-26 SBY 08:00 - 16:00", 1, 0);
count("P53 DUTY con guion largo", "13-Dec-26 DUTY 08:00–16:00", 1, 0);
count("P54 hotel en línea aparte se ignora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel: Melia Sky, Barcelona", 1, 1);

// Diciembre 2026 y .ics v3.45 (regresión anclada cada ciclo).
const ROSTER = readFileSync("./test-roster-dic2026.txt", "utf8");
{
  const r = parseRoster(ROSTER);
  const f = r.events.filter((e) => e.kind === "flight");
  check("Diciembre 2026: 24 eventos y 6 vuelos", r.events.length === 24 && f.length === 6, `eventos=${r.events.length} vuelos=${f.length}`);
  const ek185 = f.find((e) => e.summary.includes("EK185"));
  check("Diciembre 2026: EK185 04:15Z→11:50Z, evento 02:45Z→12:20Z", ek185 && ek185.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && ek185.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", `${ek185?.startUtc.toISOString()}→${ek185?.endUtc.toISOString()}`);
  const ek186 = f.find((e) => e.summary.includes("EK186"));
  check("Diciembre 2026: EK186 14:30Z→21:00Z, evento 13:25Z→21:30Z", ek186 && ek186.startUtc.toISOString() === "2026-12-14T13:25:00.000Z" && ek186.endUtc.toISOString() === "2026-12-14T21:30:00.000Z", `${ek186?.startUtc.toISOString()}→${ek186?.endUtc.toISOString()}`);
  check("Diciembre 2026: 4 sin interpretar, 15/20/24 sin evento", r.unparsed.length === 4 && !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)), `unparsed=${r.unparsed.length}`);
}
const ICS = readFileSync("./roster-ejemplo-dic2026.ics", "utf8");
check(".ics de ejemplo con PRODID v3.45", ICS.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"));

console.log(failures === 0 ? "CICLO 29 (PARSER): TODAS LAS COMPROBACIONES PASAN" : `CICLO 29 (PARSER): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
