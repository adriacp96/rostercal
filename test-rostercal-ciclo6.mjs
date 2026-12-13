// Ciclo 6 — sonda de fallos que la v3.4 no había visto.
// Cada caso se reproduce ANTES de arreglarlo (como en los ciclos 3, 4 y 5):
//  1) Fin de servicio posicional con una hora extra detrás ("Bus 15:00"):
//     antes se tomaba el 15:00 como fin de servicio y el evento terminaba
//     1 h 40 min tarde. En el ciclo 6 se cambió a terminar en la llegada
//     con aviso (con más de 2 horas no se adivinaba). En el ciclo 17 se
//     corrige de verdad: la duración (07:35) se excluye porque se conoce
//     por las horas de salida y llegada, y la hora del autobús se salta
//     por su etiqueta, así que el fin de servicio 13:20 sí se aplica y
//     el evento termina 12:20Z, sin aviso. La hora del autobús nunca se
//     convierte en fin de servicio.
//  2) "Sept" de 4 letras con año: "13-Sept-27" se leía como 2026-09-13
//     (el año se perdía y se heredaba 2026).
//  3) Report 3 h 30 min antes de la salida: la ventana posicional era de
//     3 h y el report se descartaba (el evento empezaba en la salida).
//     Un report a 4 h 30 min sigue sin aceptarse (fuera de ventana).
//  4) Standby S12 con rango explícito distinto: "S12 08:00-16:00" salía
//     como "Standby desde las 12:00" con horas de 08:00 a 16:00.
//  5) Layover de 5 días entre patas del mismo viaje: el tope de 72 h lo
//     borraba en silencio. Ahora el tope es de 7 días; más de 7 días
//     sigue sin generarse.
//  6) Formato antiguo "01 Mon" sin mes ni año: antes se le ponía el mes
//     ACTUAL en silencio. Ahora se puede pasar mes/año por defecto.
//  7) Destinos nuevos de Emirates que faltaban: CCJ (Calicut), DAD
//     (Da Nang, desde junio de 2025), SAI (Siem Reap, desde junio de
//     2025) y DAM (Damasco).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
function iso(d) { return d ? d.toISOString() : "null"; }
const flights = (r) => {
  const m = {};
  for (const e of r.events) if (e.flightNum) m[e.flightNum] = e;
  return m;
};

// --- 1) Fin de servicio con una hora extra detrás ---
const a = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20 Bus 15:00");
check("D1 'Bus 15:00' detrás: el evento termina en el fin de servicio 12:20Z, no a las 14:00Z del autobús", iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(a)["EK185"]?.endUtc));
check("D1 'Bus 15:00' detrás: ya no hay aviso de fin de servicio (se determinó: 13:20)", a.warnings.length === 0, JSON.stringify(a.warnings));
const a2 = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20");
check("D2 sin hora extra: el fin de servicio sigue siendo 12:20Z", iso(flights(a2)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(a2)["EK185"]?.endUtc));

// --- 2) "Sept" de 4 letras ---
const s1 = parseRoster("13-Sept-27 185 DXB 08:15 BCN 12:50");
check("S1 '13-Sept-27' es 2027-09-13 (antes salía 2026)", flights(s1)["EK185"]?.date === "2027-09-13", flights(s1)["EK185"]?.date);
const s2 = parseRoster("13-Sept-26 185 DXB 08:15 BCN 12:50");
check("S2 '13-Sept-26' es 2026-09-13", flights(s2)["EK185"]?.date === "2026-09-13", flights(s2)["EK185"]?.date);
const s3 = parseRoster("13-Sept 185 DXB 08:15 BCN 12:50");
check("S3 '13-Sept' sin año se lee (mes SEP)", flights(s3)["EK185"]?.date?.endsWith("-09-13") === true, flights(s3)["EK185"]?.date);

// --- 3) Report 3 h 30 min antes de la salida ---
const r1 = parseRoster("13-Dec-26 05:15 185 DXB 08:45 BCN 12:50");
check("R1 report 05:15 (3h30m antes): el evento empieza al report 01:15Z", iso(flights(r1)["EK185"]?.startUtc) === "2026-12-13T01:15:00.000Z", iso(flights(r1)["EK185"]?.startUtc));
const r2 = parseRoster("13-Dec-26 04:15 185 DXB 08:45 BCN 12:50");
check("R2 report 04:15 (4h30m antes): fuera de ventana, empieza a la salida 04:45Z", iso(flights(r2)["EK185"]?.startUtc) === "2026-12-13T04:45:00.000Z", iso(flights(r2)["EK185"]?.startUtc));

// --- 4) Standby con rango explícito ---
const t1 = parseRoster("13-Dec-26 S12 08:00-16:00");
check("T1 'S12 08:00-16:00': el título ya no dice 'desde las 12:00'", t1.events[0]?.summary === "⏳ Reserva standby", t1.events[0]?.summary);
check("T1 horas del rango: 04:00Z-12:00Z", iso(t1.events[0]?.startUtc) === "2026-12-13T04:00:00.000Z" && iso(t1.events[0]?.endUtc) === "2026-12-13T12:00:00.000Z", `${iso(t1.events[0]?.startUtc)} -> ${iso(t1.events[0]?.endUtc)}`);
const t2 = parseRoster("13-Dec-26 S12");
check("T2 'S12' sin rango: sigue siendo 'Standby desde las 12:00', día completo", t2.events[0]?.summary === "⏳ Standby desde las 12:00" && t2.events[0]?.isAllDay === true, t2.events[0]?.summary);

// --- 5) Layover de 5 días (y más de 7 días, no) ---
const l1 = parseRoster("10-Jan-27 123 DXB 09:00 LHR 13:00\n15-Jan-27 124 LHR 14:00 DXB 23:00");
const lay1 = l1.events.find((e) => e.kind === "layover");
check("L1 escala de 5 días: hay evento de layover en LHR", !!lay1 && lay1.location.includes("LHR"), lay1 ? `${lay1.kind} ${lay1.summary}` : "sin layover");
check("L1 escala de 5 días: dura 121:00 (13:00Z 10 ene -> 14:00Z 15 ene)", lay1?.restDuration === "121:00", lay1?.restDuration);
const l2 = parseRoster("10-Jan-27 123 DXB 09:00 LHR 13:00\n18-Jan-27 124 LHR 14:00 DXB 23:00");
check("L2 escala de 8 días: NO se genera layover (tope 7 días)", !l2.events.some((e) => e.kind === "layover"), `eventos=${l2.events.map((e) => e.kind).join(",")}`);

// --- 6) Formato antiguo "01 Mon" con mes por defecto ---
const g1 = parseRoster("01 Mon XX\n02 Tue XX", { defaultYear: 2027, defaultMonth: 0 });
check("G1 legacy con mes por defecto 2027-01: fechas 2027-01-01 y 2027-01-02", g1.events.map((e) => e.date).join(",") === "2027-01-01,2027-01-02", g1.events.map((e) => e.date).join(","));
const g2 = parseRoster("01 Mon XX\n02 Tue XX", { defaultYear: 2026, defaultMonth: 10 });
check("G2 legacy con mes por defecto 2026-11: fechas 2026-11-01 y 2026-11-02", g2.events.map((e) => e.date).join(",") === "2026-11-01,2026-11-02", g2.events.map((e) => e.date).join(","));
const g3 = parseRoster("30-Dec-26 07:00 215 DXB 08:45 LAX 14:14\n01-Jan 216 LAX 16:03 DXB 20:02", { defaultYear: 2026, defaultMonth: 11 });
check("G3 con mes por defecto: el 01-ene sin año sube a 2027", flights(g3)["EK216"]?.date === "2027-01-01", flights(g3)["EK216"]?.date);
const g4 = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50", { defaultYear: 2020, defaultMonth: 0 });
check("G4 el mes por defecto NO pisa una fecha completa del texto", flights(g4)["EK185"]?.date === "2026-12-13", flights(g4)["EK185"]?.date);

// --- 7) Aeropuertos nuevos (salida DXB 09:00 = 05:00Z) ---
const newAirports = [
  ["CCJ", "2027-01-15T10:00:00.000Z"], // Calicut +5:30 (15:30 local = 10:00Z; la primera expectativa del test, 09:00Z, estaba mal: es el código el que tiene razón)
  ["DAD", "2027-01-15T08:30:00.000Z"], // Da Nang +7
  ["SAI", "2027-01-15T08:30:00.000Z"], // Siem Reap +7
  ["DAM", "2027-01-15T12:30:00.000Z"], // Damasco +3
];
for (const [code, arrUTC] of newAirports) {
  const r = parseRoster(`15-Jan-27 123 DXB 09:00 ${code} 15:30`);
  check(`${code} en la tabla (llegada ${arrUTC})`, iso(flights(r)["EK123"]?.arrUTC) === arrUTC, iso(flights(r)["EK123"]?.arrUTC));
}
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);

// --- 8) El .ics de diciembre sigue igual (salvo PRODID/DTSTAMP) ---
import { readFileSync } from "node:fs";
const dec = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"));
const ics = generateICS(dec.events);
check("ICS diciembre: 24 eventos, CRLF, máx. 75 octetos", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.endsWith("\r\n") && Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length)) <= 75, `eventos=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
check("ICS diciembre: EK185 termina al fin de servicio 12:20Z", ics.includes("DTSTART:20261213T024500Z") && ics.includes("DTEND:20261213T122000Z"));

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 6 PASAN" : `\n${failures} PRUEBAS DEL CICLO 6 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
