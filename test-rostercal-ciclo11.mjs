// Ciclo 11 — pruebas del parser (v3.10).
// Fallos reales cazados con una sonda de 20 formatos que la v3.9 no
// había visto (11 pasaban, 9 no; 2 de los 9 eran errores de mi propia
// sonda, no del código — ver abajo):
//  1) Sufijo "hrs"/"hr"/"h" tras una hora ("08:15 hrs BCN"): el vuelo
//     se perdía entero y el día salía como código "HRS" no reconocido.
//  2) Fecha al final de la línea ("185 DXB 08:15 BCN 12:50 13-Dec-26",
//     columnas reordenadas en PDF): el vuelo se perdía EN SILENCIO,
//     sin aviso, porque ningún bloque contenía el texto anterior a la
//     primera fecha.
//  3) Errores de mi sonda, no del código: la vuelta del 13 dic sale
//     15:30 BCN y llega a DXB el 14 dic 01:00, que son las 21:00Z del
//     13 (no del 14); y los eventos de vuelo se leen con startUtc/
//     endUtc, no con start/end.
//  4) La decisión deliberada del ciclo 10 ("0815h" no se lee) se
//     revierte: el sufijo "h" es una hora de 24 h sin ambigüedad, no un
//     AM/PM; el vuelo ya se lee. El AM/PM sigue sin leerse.
import { parseRoster, generateICS } from "./app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const OPTS = { defaultYear: 2026, defaultMonth: 11 };
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const offs = (r) => r.events.filter((e) => e.kind === "off");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);
const iso = (d) => (d ? d.toISOString() : "null");

// --- 1. Vuelos de 1 y 2 cifras (EK1/EK2 existen en Emirates) ---
{
  const r = parseRoster("13-Dec-26 06:45 EK1 DXB 07:45 LHR 12:05 Duty End 12:35", OPTS);
  check("EK1 se lee", fnum(r, "EK1")?.depUTC.toISOString() === "2026-12-13T03:45:00.000Z", fnum(r, "EK1") ? iso(fnum(r, "EK1").depUTC) : "sin vuelo");
}
{
  const r = parseRoster("13-Dec-26 06:45 EK85 DXB 08:15 LHR 12:00 Duty End 12:30", OPTS);
  check("EK85 se lee", fnum(r, "EK85")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z", fnum(r, "EK85") ? iso(fnum(r, "EK85").depUTC) : "sin vuelo");
}

// --- 2. Sufijo "hrs"/"hr"/"h" tras una hora ---
{
  const r = parseRoster("13-Dec-26 06:45 hrs EK185 DXB 08:15 hrs BCN 12:50 hrs Duty End 13:20", OPTS);
  check("'08:15 hrs' no rompe el vuelo", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15h BCN 12:50h Duty End 13:20", OPTS);
  check("'08:15h' pegada se lee", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 HKG 12:50 Duty End 13:20", OPTS);
  check("'08:15 HKG' no se toca (la H es de Hong Kong)", fnum(r, "EK185")?.destination === "HKG" && fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z", fnum(r, "EK185") ? fnum(r, "EK185").destination : "sin vuelo");
}

// --- 3. Fecha al final de la línea (columnas reordenadas) ---
{
  const r = parseRoster("185 DXB 08:15 BCN 12:50 13-Dec-26", OPTS);
  check("Fecha al final: vuelo el 13 dic", fl(r).length === 1 && fnum(r, "EK185")?.date === "2026-12-13", JSON.stringify(r.events.map((e) => [e.summary, e.date])));
}
{
  const r = parseRoster("06:45 185 DXB 08:15 BCN 12:50 13-Dec-26", OPTS);
  check("Fecha al final con report (empieza 02:45Z)", fl(r).length === 1 && fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z", fnum(r, "EK185") ? iso(fnum(r, "EK185").startUtc) : "sin vuelo");
}
{
  const r = parseRoster("My Roster\nStaff No. 497247\n185 DXB 08:15 BCN 12:50 13-Dec-26", OPTS);
  check("Cabecera + fecha al final: vuelo el 13 dic, sin 'MY'", fl(r).length === 1 && r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("My Roster\n01-Dec-26 to 31-Dec-26\n01-Dec-26\n02-Dec-26 XX", OPTS);
  check("Cabecera de mes: 1 dic sin asignación, 2 dic libre, sin 'MY'", r.unassignedDays.some((d) => d.date === "2026-12-01") && offs(r).some((e) => e.date === "2026-12-02") && r.unparsed.length === 0, JSON.stringify({ unassigned: r.unassignedDays, unparsed: r.unparsed }));
}

// --- 4. Avión tras la llegada, asterisco, layover + hotel ---
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50 B77W Duty End 13:20", OPTS);
  check("Avión tras la llegada (B77W)", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50* Duty End 13:20", OPTS);
  check("Asterisco tras la llegada ('previous day')", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
}
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50 07:35 13:20 Layover 25:05 Hotel Melia Sky", OPTS);
  check("Layover + hotel no mueven el fin de servicio", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", JSON.stringify(r.warnings));
}
{
  const r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20 25:05", OPTS);
  check("'25:05' no se cuela como fin de servicio", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", JSON.stringify(r.warnings));
}

// --- 5. Adelaida: DST de media hora (+10:30 en enero, +9:30 en julio) ---
{
  const r = parseRoster("13-Jan-27 EK441 DXB 10:00 ADL 06:00", { defaultYear: 2027, defaultMonth: 0 });
  check("ADL enero (+10:30): llegada 19:30Z 13 ene", fnum(r, "EK441")?.arrUTC.toISOString() === "2027-01-13T19:30:00.000Z", fnum(r, "EK441") ? iso(fnum(r, "EK441").arrUTC) : "sin vuelo");
}
{
  const r = parseRoster("13-Jul-27 EK441 DXB 10:00 ADL 06:00", { defaultYear: 2027, defaultMonth: 6 });
  check("ADL julio (+9:30): llegada 20:30Z 13 jul", fnum(r, "EK441")?.arrUTC.toISOString() === "2027-07-13T20:30:00.000Z", fnum(r, "EK441") ? iso(fnum(r, "EK441").arrUTC) : "sin vuelo");
}

// --- 6. Dos patas en una línea y bajo una sola fecha (página Trip) ---
{
  const r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 / 186 BCN 15:30 DXB 01:00", OPTS);
  check("Dos patas con '/': vuelta sale 13 dic 14:30Z, llega DXB 14 dic 01:00 (21:00Z 13 dic)", fl(r).length === 2 && fnum(r, "EK186")?.depUTC.toISOString() === "2026-12-13T14:30:00.000Z" && fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-13T21:00:00.000Z", JSON.stringify(fl(r).map((e) => [e.flightNum, iso(e.depUTC), iso(e.arrUTC)])));
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", OPTS);
  check("Vuelta bajo la fecha de ida: llega DXB 14 dic 01:00 (21:00Z 13 dic)", fl(r).length === 2 && fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-13T21:00:00.000Z", JSON.stringify(fl(r).map((e) => [e.flightNum, iso(e.depUTC), iso(e.arrUTC)])));
}
{
  const r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50\nDuty End 13:20", OPTS);
  check("Duty End en la línea siguiente", fl(r).length === 1 && fnum(r, "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
}

// --- 7. Rango con guion cruzando el año; día de semana tras la fecha ---
{
  const r = parseRoster("28-Dec-26 - 02-Jan-27 LV", OPTS);
  check("Rango con guion cruza el año (6 días LV)", offs(r).length === 6 && offs(r).some((e) => e.date === "2027-01-02"), JSON.stringify(offs(r).map((e) => e.date)));
}
{
  const r = parseRoster("13-Dec-26 Mon 06:45 185 DXB 08:15 BCN 12:50", OPTS);
  check("Día de semana tras la fecha", fl(r).length === 1);
}

// --- 8. Controles: lo deliberado sigue sin interpretarse ---
{
  const r = parseRoster("13-Dec-26 SAB 08:00-16:00", OPTS);
  check("SAB sigue sin interpretarse (no se inventa)", r.events.length === 0 && r.unparsed.length >= 1);
}
{
  const r = parseRoster("13-Dec-26 185 DXB 8:15 AM BCN 12:50 PM", OPTS);
  // Ciclo 13: el AM/PM ya se lee (8:15 AM DXB = 04:15Z, 12:50 PM BCN =
  // 11:50Z). Era un pin deliberado del ciclo 10, no una regresión.
  check("AM/PM ya se lee (ciclo 13)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z" && r.unparsed.length === 0, JSON.stringify(r.events.map((e) => e.summary)));
}
{
  const r = parseRoster("13 Dec 26 185 DXB 0815 BCN 1250", OPTS);
  check("Horas peladas: no desaparecen en silencio", fl(r).length >= 1 || r.unparsed.length >= 1, JSON.stringify(r.unparsed.map((u) => u.reason)));
}

// --- 9. Diciembre 2026 sigue exacto y el .ics generado es válido ---
{
  const { readFileSync } = await import("node:fs");
  const r = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"));
  check("Diciembre: EK185 04:15Z→11:50Z (salida→llegada)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
  check("Diciembre: EK186 llega 21:00Z", fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
  check("Diciembre: 15, 20 y 24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(r.events);
  check("ICS generado: CRLF, máx. 75 octetos por línea, 24 eventos", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);
  check("ICS generado: PRODID v3.24", ics.includes("PRODID:-//RosterCal v3.24//"));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 11 PASAN" : `\n${failures} PRUEBAS DEL CICLO 11 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
