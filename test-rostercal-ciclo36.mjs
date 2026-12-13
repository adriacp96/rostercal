// Ciclo 36 — parser: ruta con "to" y dos horas peladas ("EK185 DXB to
// BCN 08:15 12:50"), etiquetas clave-valor con dos puntos ("Date:
// 13-Dec-26 Flight: EK185 From: DXB 08:15 To: BCN 12:50"), fecha pegada
// con guion ("EK185-13DEC", "EK185-13-DEC-26", "EK185-13DEC26"), ida y
// vuelta con guion entre números ("EK185-186 DXB-BCN 08:15-12:50 /
// 15:30-01:00"), y la ventana de duty del propio vuelo ("Duty:
// 06:45-13:20", "Duty ends 13:20", "Duty End Time: 13:20") que ya no
// dispara el aviso DUTY en un día con vuelo (un DUTY pelado o un
// Standby en día con vuelo siguen avisando). Controles: diciembre 2026,
// .ics v3.45.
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

flight("P1 hrs tras las horas", "13-Dec-26 EK185 DXB 08:15 hrs BCN 12:50 hrs", "04:15", "11:50");
// 2. Fecha con puntos
flight("P2 fecha con puntos", "13.12.26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 3. Fecha ISO con barras
flight("P3 fecha ISO con barras", "2026/12/13 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 4. Fecha d/m/Y
flight("P4 fecha d/m/Y", "13/12/2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 5. Avión tras la llegada
flight("P5 avión tras la llegada", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 B777-300ER", "04:15", "11:50");
// 6. Número con espacio EK 185
flight("P6 número con espacio", "13-Dec-26 EK 185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 7. Todo en minúsculas con espacio
flight("P7 minúsculas con espacio", "13-dec-26 ek 185 dxb 08:15 bcn 12:50", "04:15", "11:50");
// 8. Ruta con "to"
flight("P8 ruta con to", "13-Dec-26 EK185 DXB to BCN 08:15 12:50", "04:15", "11:50");
// 9. Frase "departs/arrives"
flight("P9 frase departs arrives", "13-Dec-26 Flight EK185 departs DXB 08:15 arrives BCN 12:50", "04:15", "11:50");
// 10. AM/PM sin espacio
flight("P10 am pm sin espacio", "13-Dec-26 EK185 DXB 8:15am BCN 12:50pm", "04:15", "11:50");
// 11. Puerta tras el vuelo
flight("P11 puerta tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Gate B12", "04:15", "11:50");
// 12. Asiento tras el vuelo
flight("P12 asiento tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 Seat 12A", "04:15", "11:50");
// 13. Standby con fecha y rango
count("P13 standby fecha y rango", "SBY 13-Dec-26 08:00-16:00", 1, 0, 0);
// 14. "Day off" deletreado
count("P14 day off deletreado", "13-Dec-26 Day off", 1, 0, 0);
// 15. Número con cero a la izquierda EK0185
flight("P15 EK0185", "13-Dec-26 EK0185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 16. Día de semana completo + mes completo
flight("P16 weekday completo", "Sunday 13 December 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 17. Mes primero con coma
flight("P17 mes primero con coma", "Dec 13, 2026 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 18. Rango duty antes del vuelo
flight("P18 duty range antes", "Duty: 06:45-13:20 EK185 DXB 08:15 BCN 12:50 13-Dec-26", "02:45", "12:20");
// 19. Check-in closes tras el vuelo
flight("P19 check-in closes", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in closes 07:45", "04:15", "11:50");
// 20. Hotel check-in tras la llegada (no es duty end)
flight("P20 hotel check-in", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel check-in 14:00", "04:15", "11:50");
// 21. Separador pipe entre patas
legs("P21 pipe entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 | EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 22. Etiquetas clave-valor Date/Flight/From/To
flight("P22 clave-valor", "Date: 13-Dec-26 Flight: EK185 From: DXB 08:15 To: BCN 12:50", "04:15", "11:50");
// 23. Fecha con dos puntos
flight("P23 fecha con dos puntos", "13-Dec-26: EK185 DXB 08:15 BCN 12:50", "04:15", "11:50");
// 24. Hora antes del número
flight("P24 hora antes del número", "13 Dec 26 08:15 EK185 DXB BCN 12:50", "04:15", "11:50");
// 25. "and" entre patas
legs("P25 and entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 and EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 26. "Return flight" como etiqueta de la vuelta
legs("P26 return flight", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReturn flight EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 27. Cabecera Trip inline
flight("P27 trip inline", "Trip 6215: EK185 DXB 08:15 BCN 12:50 13-Dec-26", "04:15", "11:50");
// 28. Dos días en dos líneas
legs("P28 dos días", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
// 29. FDP tras el vuelo (pin actualizado en el ciclo 43: FDP es una
// DURACIÓN —Flight Duty Period, 13 h 20 min—, no una hora de reloj, así
// que "FDP 13:20" no es el fin de servicio; el evento termina en la
// llegada. Igual que "Duration"/"Block time"/"Flight time". El pin del
// ciclo 36 lo leía como fin de servicio, 12:20Z.)
flight("P29 FDP tras el vuelo", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 FDP 13:20", "04:15", "11:50");
// 30. Layover deletreado con horas
count("P30 layover deletreado", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover in BCN 25h 05m\nEK186 BCN 15:30 DXB 01:00", 3, 2, 0);
// 31. Overnight tras el vuelo
count("P31 overnight", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOvernight in BCN\nEK186 BCN 15:30 DXB 01:00", 3, 2, 0);
// 32. SICK un día
count("P32 SICK", "13-Dec-26 SICK", 1, 0, 0);
// 33. Ground transport con hora tras el vuelo (no es report ni duty end)
flight("P33 ground transport hora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nGround transport 07:00", "04:15", "11:50");
// 34. Per diem tras el vuelo
flight("P34 per diem", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nPer diem 45.00", "04:15", "11:50");
// 35. Crew rest con hora tras el vuelo
flight("P35 crew rest hora", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCrew rest 10:00", "04:15", "11:50");
// 36. E-Gate closes tras el vuelo
flight("P36 e-gate closes", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate closes 06:15", "04:15", "11:50");
// 37. "Duty ends" deletreado
flight("P37 duty ends", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty ends 13:20", "04:15", "12:20");
// 38. "Report time:" con dos puntos
flight("P38 report time colon", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReport time: 06:45", "02:45", "11:50");
// 39. "Show time" tras el vuelo
flight("P39 show time", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nShow time 06:45", "02:45", "11:50");
// 40. "Briefing" tras el vuelo
flight("P40 briefing", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBriefing 06:45", "02:45", "11:50");
// 41. "Operated by Emirates" tras el vuelo
flight("P41 operated by", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nOperated by Emirates", "04:15", "11:50");
// 42. "Next flight" como etiqueta
legs("P42 next flight", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext flight EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 43. Punto y coma entre patas
legs("P43 punto y coma", "13-Dec-26 EK185 DXB 08:15 BCN 12:50; EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 44. Layover entre patas en línea propia
count("P44 layover entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05\nEK186 BCN 15:30 DXB 01:00", 3, 2, 0);
// 45. Guion entre patas
legs("P45 guion entre patas", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 - EK186 BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
// 46. DST Europa: 29-mar-26 BCN ya en horario de verano (+2)
flight("P46 DST marzo BCN", "29-Mar-26 EK185 DXB 08:15 BCN 12:50", "04:15", "10:50", "2026-03-29");
// 47. DST Europa: 25-oct-26 BCN ya en horario de invierno (+1)
flight("P47 DST octubre BCN", "25-Oct-26 EK185 DXB 08:15 BCN 12:50", "04:15", "11:50", "2026-10-25");
// 48. DST EEUU: 8-mar-26 LAX ya en horario de verano (-7)
flight("P48 DST marzo LAX", "08-Mar-26 EK215 DXB 08:45 LAX 14:14", "04:45", "21:14", "2026-03-08");
// 49. Hora con segundos
flight("P49 segundos", "13-Dec-26 EK185 DXB 08:15:00 BCN 12:50:00", "04:15", "11:50");
// 50. Fecha pegada al número con guion: EK185-13DEC
flight("P50 fecha pegada guion", "EK185-13DEC DXB 08:15 BCN 12:50", "04:15", "11:50");

flight("B1 to con coma tras el destino", "13-Dec-26 EK185 DXB to BCN, 08:15 12:50", "04:15", "11:50");
count("B2 to con una sola hora: incompleto, sin inventar", "13-Dec-26 EK185 DXB to BCN 08:15", 0, 0, 1);
legs("B3 dos patas con to", "13-Dec-26 EK185 DXB to BCN 08:15 12:50 EK186 BCN to DXB 15:30 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);
flight("B15 report antes del to", "Report 06:45 EK185 DXB to BCN 08:15 12:50 13-Dec-26", "02:45", "11:50");
flight("B17 to + Duty End", "13-Dec-26 EK185 DXB to BCN 08:15 12:50\nDuty End 13:20", "04:15", "12:20");
flight("B19 to en minúsculas", "13-dec-26 ek185 dxb to bcn 08:15 12:50", "04:15", "11:50");
flight("B20 To con mayúscula", "13-Dec-26 EK185 DXB To BCN 08:15 12:50", "04:15", "11:50");
count("B16 from/to sin número: sin interpretar", "13-Dec-26 From DXB 08:15 To BCN 12:50", 0, 0, 1);

// Variantes de fecha pegada con guion
flight("B5 fecha con guiones EK185-13-DEC-26", "EK185-13-DEC-26 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("B6 guion + año pegado EK185-13DEC26", "EK185-13DEC26 DXB 08:15 BCN 12:50", "04:15", "11:50");
flight("B7 guion en minúsculas", "ek185-13dec dxb 08:15 bcn 12:50", "04:15", "11:50");
flight("B8 barra + guiones (control)", "EK185/13-DEC-26 DXB 08:15 BCN 12:50", "04:15", "11:50");
legs("B18 dos patas con guion-fecha", "EK185-13DEC DXB 08:15 BCN 12:50 EK186-14DEC BCN 15:30 DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-14 14:30→21:00"]);
legs("B9 EK185-186 con guion: ida y vuelta", "13-Dec-26 EK185-186 DXB-BCN 08:15-12:50 / 15:30-01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);

// Variantes del aviso DUTY
flight("B10 Duty End Time", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty End Time: 13:20", "04:15", "12:20", undefined, 0);
flight("B11 Duty con espacios en el guion", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45 - 13:20", "02:45", "12:20", undefined, 0);
count("B12 Standby en día con vuelo sigue avisando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nStandby 08:00-16:00", 1, 1, 1);
count("B13 DUTY pelado en día con vuelo sigue avisando", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDUTY 08:00-16:00", 1, 1, 1);
count("B14 Duty rango + SBY sigue avisando por el SBY", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty: 06:45-13:20 SBY", 1, 1, 1);

// Clave-valor con vuelta
legs("B4 clave-valor con vuelta", "Date: 13-Dec-26 Flight: EK185 From: DXB 08:15 To: BCN 12:50\nFlight: EK186 From: BCN 15:30 To: DXB 01:00", ["2026-12-13 04:15→11:50", "2026-12-13 14:30→21:00"]);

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

console.log(failures === 0 ? "CICLO 36: TODAS LAS COMPROBACIONES PASAN" : `CICLO 36: ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
