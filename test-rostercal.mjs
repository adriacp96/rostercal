// Test harness for MY OWN rewritten RosterCal v3 parser (not the old repo code).
// Feeds the verified December 2026 Print-view roster and asserts UTC times.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync, writeFileSync } from "node:fs";

const roster = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
const { events, unparsed, warnings, unassignedDays, unknownAirports } = parseRoster(roster);

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
function iso(d) { return d ? d.toISOString() : "null"; }
const byFlight = {};
for (const e of events) if (e.flightNum) byFlight[e.flightNum] = e;

console.log("--- events ---");
for (const e of events) console.log(e.date, e.kind, e.summary, "|", iso(e.startUtc), "->", iso(e.endUtc), e.isAllDay ? "(all-day)" : "");
console.log("--- unparsed ---", unparsed);
console.log("--- unassigned ---", unassignedDays);
console.log("--- warnings ---", warnings, "unknown airports:", unknownAirports);

// Verified UTC times (independent, from the SharePoint investigation)
check("EK215 dep 04:45Z 30 Nov", byFlight["EK215"] && iso(byFlight["EK215"].depUTC) === "2026-11-30T04:45:00.000Z", iso(byFlight["EK215"]?.depUTC));
check("EK215 arr 22:14Z 30 Nov (same calendar day, 17:29)", byFlight["EK215"] && iso(byFlight["EK215"].arrUTC) === "2026-11-30T22:14:00.000Z", iso(byFlight["EK215"]?.arrUTC));
check("EK216 dep 00:03Z 3 Dec", byFlight["EK216"] && iso(byFlight["EK216"].depUTC) === "2026-12-03T00:03:00.000Z", iso(byFlight["EK216"]?.depUTC));
check("EK216 arr 16:02Z 3 Dec", byFlight["EK216"] && iso(byFlight["EK216"].arrUTC) === "2026-12-03T16:02:00.000Z", iso(byFlight["EK216"]?.arrUTC));
check("EK185 dep 04:15Z 13 Dec", byFlight["EK185"] && iso(byFlight["EK185"].depUTC) === "2026-12-13T04:15:00.000Z");
check("EK185 arr 11:50Z 13 Dec", byFlight["EK185"] && iso(byFlight["EK185"].arrUTC) === "2026-12-13T11:50:00.000Z");
check("EK186 dep 14:30Z 14 Dec", byFlight["EK186"] && iso(byFlight["EK186"].depUTC) === "2026-12-14T14:30:00.000Z");
check("EK186 arr 21:00Z 14 Dec (01:00 DXB 15 Dec)", byFlight["EK186"] && iso(byFlight["EK186"].arrUTC) === "2026-12-14T21:00:00.000Z", iso(byFlight["EK186"]?.arrUTC));
check("EK220 dep 01:20Z 28 Dec", byFlight["EK220"] && iso(byFlight["EK220"].depUTC) === "2026-12-28T01:20:00.000Z", iso(byFlight["EK220"]?.depUTC));
check("EK220 arr 15:10Z 28 Dec", byFlight["EK220"] && iso(byFlight["EK220"].arrUTC) === "2026-12-28T15:10:00.000Z", iso(byFlight["EK220"]?.arrUTC));
check("EK188 dep 19:40Z 1 Jan 2027 (cruce de año)", byFlight["EK188"] && iso(byFlight["EK188"].depUTC) === "2027-01-01T19:40:00.000Z", iso(byFlight["EK188"]?.depUTC));
check("EK188 arr 02:10Z 2 Jan 2027", byFlight["EK188"] && iso(byFlight["EK188"].arrUTC) === "2027-01-02T02:10:00.000Z", iso(byFlight["EK188"]?.arrUTC));

// Report start: flight event starts at report time
check("EK185 empieza a report 06:45 DXB = 02:45Z", byFlight["EK185"] && iso(byFlight["EK185"].startUtc) === "2026-12-13T02:45:00.000Z", iso(byFlight["EK185"]?.startUtc));
check("EK215 empieza a report 07:00 DXB = 03:00Z", byFlight["EK215"] && iso(byFlight["EK215"].startUtc) === "2026-11-30T03:00:00.000Z", iso(byFlight["EK215"]?.startUtc));

// No invented arrivals
for (const fl of ["EK538", "EK566", "EK219", "EK187"]) {
  check(`${fl} NO se inventa (sin llegada)`, !byFlight[fl]);
}
check("4 tramos sin llegada marcados como no interpretados", unparsed.filter(u => /no cuadra|falta la hora de llegada/i.test(u.reason)).length >= 4 || unparsed.length >= 4, `unparsed=${unparsed.length}`);

// XX / LV all-day
const off = events.filter(e => e.isAllDay && e.category === "off");
check("8 días XX de día completo (4, 5, 12, 19, 22, 23, 29, 30 dic)", off.filter(e => e.code === "XX").length === 8, `XX=${off.filter(e => e.code === "XX").length}`);
check("6 días LV de día completo", off.filter(e => e.code === "LV").length === 6, `LV=${off.filter(e => e.code === "LV").length}`);
check("XX 4 dic: DTSTART 20261204", off.some(e => e.date === "2026-12-04"));

// AJA training timed in DXB
const aja1 = events.find(e => e.code === "AJA1");
check("AJA1 06:45-15:30 DXB = 02:45Z-11:30Z", aja1 && iso(aja1.startUtc) === "2026-12-16T02:45:00.000Z" && iso(aja1.endUtc) === "2026-12-16T11:30:00.000Z", aja1 ? `${iso(aja1.startUtc)} -> ${iso(aja1.endUtc)}` : "missing");
const aja2 = events.find(e => e.code === "AJA2");
check("AJA2 07:00-15:30 DXB = 03:00Z-11:30Z", aja2 && iso(aja2.startUtc) === "2026-12-17T03:00:00.000Z" && iso(aja2.endUtc) === "2026-12-17T11:30:00.000Z");

// Blank days: 15, 20, 24 Dec must NOT create off events; 01 Dec is layover day, not unassigned
check("15 dic sin evento", !events.some(e => e.date === "2026-12-15"));
check("20 dic sin evento", !events.some(e => e.date === "2026-12-20"));
check("24 dic sin evento", !events.some(e => e.date === "2026-12-24"));
check("01 dic cubierto por layover LAX, no en sin asignación", !unassignedDays.some(d => d.date === "2026-12-01"));
check("15 dic sí listado como sin asignación (informativo)", unassignedDays.some(d => d.date === "2026-12-15"));

// Layovers
const lays = events.filter(e => e.kind === "layover" || e.kind === "turnaround");
console.log("layovers:", lays.map(l => `${l.summary} ${iso(l.startUtc)} -> ${iso(l.endUtc)}`));
check("Layover LAX existe", lays.some(l => l.location?.includes("LAX")));
check("Layover BCN existe", lays.some(l => l.location?.includes("BCN")));

// ICS validation (independent of the app's own fold logic)
const ics = generateICS(events);
writeFileSync("/home/hatch/workspace/rostercal-mejorado/test-output.ics", ics);
const buf = Buffer.from(ics, "utf8");
const lines = ics.split("\r\n");
check("ICS termina en CRLF", ics.endsWith("\r\n"));
check("ICS sin LF sueltos", !/[^\r]\n/.test(ics));
check("ICS máx 75 octetos por línea", Math.max(...lines.map(l => Buffer.byteLength(l, "utf8"))) <= 75, `max=${Math.max(...lines.map(l => Buffer.byteLength(l, "utf8")))}`);
check("ICS tiene BEGIN/END VCALENDAR", ics.startsWith("BEGIN:VCALENDAR") && ics.includes("END:VCALENDAR"));
check("ICS VEVENT count = events", (ics.match(/BEGIN:VEVENT/g) || []).length === events.length, `${(ics.match(/BEGIN:VEVENT/g) || []).length} vs ${events.length}`);
check("ICS UID únicos", new Set([...ics.matchAll(/^UID:(.+)$/gm)].map(m => m[1])).size === events.length);
check("ICS alarma solo en vuelos", (ics.match(/BEGIN:VALARM/g) || []).length === Object.keys(byFlight).length, `alarms=${(ics.match(/BEGIN:VALARM/g) || []).length} flights=${Object.keys(byFlight).length}`);
check("ICS sin 'A380' inventado", !ics.includes("A380"));
check("ICS sin Supabase / URLs externas", !ics.includes("supabase") && !ics.includes("flightradar24"));

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASAN" : `\n${failures} PRUEBAS FALLAN`);
process.exit(failures === 0 ? 0 : 1);
