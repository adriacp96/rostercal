// Ciclo 3 — pruebas nuevas para la v3.2.
// Fallos reales cazados probando pegados en formatos distintos (no se
// inventa ninguna hora ni ningún dato de vuelo):
//  1) El año se comía el número de vuelo: "13 Dec 185 DXB..." creaba un
//     evento en el año 185 (o lo perdía entero, sin avisar).
//  2) Una coincidencia falsa ("13 DEC 185 DXB 08:15" como vuelo 13)
//     consumía toda la fila y el vuelo real desaparecía.
//  3) En un turnaround en una sola fila, el fin de servicio del primer
//     tramo se colaba como report del segundo (EK567 empezaba a las
//     18:05 en vez de a su salida).
//  4) El fin de servicio sin etiqueta ("... BCN 12:50 07:35 13:20") se
//     ignoraba: el evento terminaba en la llegada, 30 min antes.
//  5) "13/Dec/26" no se reconocía como fecha: el roster entero se
//     rechazaba. Mes completo ("December 2026") no capturaba el año.
//  6) Standby "0600-1800" sin dos puntos quedaba no interpretado.
//  7) Un código desconocido con horas (ZQ7) se tragaba como "sin
//     asignación", sin avisar.
//  8) El marcador avisaba "Roster copiado" antes de que el portapapeles
//     terminara (la promesa no se esperaba): podía mentir.
//  9) Con el cuadro vacío, "Generar" dejaba el .ics viejo listo para
//     importar. 10) El service worker devolvía index.html hasta para un
//     icono que fallara. 11) Faltaban destinos de Emirates (KTM, NAP...).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";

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

// --- 1) El año ya no se come el número de vuelo ---
const q1 = parseRoster("13 Dec 185 DXB 08:15 BCN 12:50");
check("Q1 '13 Dec 185' no crea un evento en el año 185", flights(q1)["EK185"] && flights(q1)["EK185"].date === "2026-12-13", flights(q1)["EK185"]?.date);
check("Q1 EK185 horas UTC correctas", iso(flights(q1)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(q1)["EK185"]?.arrUTC) === "2026-12-13T11:50:00.000Z");
const q2 = parseRoster("13-Dec 185 DXB 08:15 BCN 12:50");
check("Q2 '13-Dec 185' tampoco inventa el año 185", flights(q2)["EK185"] && flights(q2)["EK185"].date === "2026-12-13", flights(q2)["EK185"]?.date);
const q1b = parseRoster("13 Dec 26 185 DXB 08:15 BCN 12:50");
check("Q1b '13 Dec 26 185' sigue funcionando", flights(q1b)["EK185"]?.date === "2026-12-13");
const q1c = parseRoster("13 Dec 2026 185 DXB 08:15 BCN 12:50");
check("Q1c año de 4 cifras tras espacio", flights(q1c)["EK185"]?.date === "2026-12-13");

// --- 2) Mes completo y barra: el año se captura, la fecha se reconoce ---
const q3 = parseRoster("13 December 2026 06:45 185 DXB 08:15 BCN 12:50");
check("Q3 '13 December 2026' con report 02:45Z", flights(q3)["EK185"] && iso(flights(q3)["EK185"].startUtc) === "2026-12-13T02:45:00.000Z", iso(flights(q3)["EK185"]?.startUtc));
const q3b = parseRoster("13 January 2027 06:45 185 DXB 08:15 BCN 12:50");
check("Q3b '13 January 2027' no cae en 2026", flights(q3b)["EK185"]?.date === "2027-01-13", flights(q3b)["EK185"]?.date);
const q4 = parseRoster("13/Dec/26 06:45 185 DXB 08:15 BCN 12:50");
check("Q4 '13/Dec/26' se reconoce", flights(q4)["EK185"] && iso(flights(q4)["EK185"].depUTC) === "2026-12-13T04:15:00.000Z");
const q4b = parseRoster("13/12/2026 06:45 185 DXB 08:15 BCN 12:50");
check("Q4b '13/12/2026' numérico con barra", flights(q4b)["EK185"]?.date === "2026-12-13");

// --- 3) Turnaround en una sola fila: el report del 2º tramo no se inventa ---
const p1 = parseRoster("21-Dec-26 12:05 566 DXB 13:35 BLR 17:35 04:00 18:05 567 BLR 20:20 DXB 23:00 02:40 23:30");
const p1f = flights(p1);
check("P1 EK566 empieza al report 12:05 DXB = 08:05Z", iso(p1f["EK566"]?.startUtc) === "2026-12-21T08:05:00.000Z", iso(p1f["EK566"]?.startUtc));
check("P1 EK566 termina al fin de servicio 18:05 BLR = 12:35Z", iso(p1f["EK566"]?.endUtc) === "2026-12-21T12:35:00.000Z", iso(p1f["EK566"]?.endUtc));
check("P1 EK567 NO empieza a las 18:05 (fin del tramo anterior)", iso(p1f["EK567"]?.startUtc) === "2026-12-21T14:50:00.000Z", iso(p1f["EK567"]?.startUtc));
check("P1 EK567 termina al fin de servicio 23:30 DXB = 19:30Z", iso(p1f["EK567"]?.endUtc) === "2026-12-21T19:30:00.000Z", iso(p1f["EK567"]?.endUtc));
check("P1 el turnaround va del fin del 566 a la salida del 567", p1.events.some(e => e.kind === "turnaround" && iso(e.startUtc) === "2026-12-21T12:35:00.000Z" && iso(e.endUtc) === "2026-12-21T14:50:00.000Z"));

// --- 4) Fin de servicio posicional (sin etiqueta) ---
const q5 = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20");
check("Q5 el evento termina al fin de servicio 13:20 BCN = 12:20Z, no a la llegada", iso(flights(q5)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(q5)["EK185"]?.endUtc));
const q7 = parseRoster("31-Dec-26 23:00 999 DXB 23:30 LHR 03:45 04:15 04:15");
check("Q7 vuelo nocturno: empieza 19:00Z 31 dic y termina 04:15Z 1 ene", iso(flights(q7)["EK999"]?.startUtc) === "2026-12-31T19:00:00.000Z" && iso(flights(q7)["EK999"]?.endUtc) === "2027-01-01T04:15:00.000Z", `${iso(flights(q7)["EK999"]?.startUtc)} -> ${iso(flights(q7)["EK999"]?.endUtc)}`);

// --- 5) Standby sin dos puntos y código desconocido ---
const q8 = parseRoster("08-Jan-27 SBY 0600-1800");
check("Q8 SBY 0600-1800 se interpreta (02:00Z-14:00Z)", q8.events.some(e => e.code === "SBY" && iso(e.startUtc) === "2027-01-08T02:00:00.000Z" && iso(e.endUtc) === "2027-01-08T14:00:00.000Z") && q8.unparsed.length === 0);
const q9 = parseRoster("09-Jan-27 ZQ7 08:00-16:00");
check("Q9 código ZQ7 no se traga como 'sin asignación'", q9.events.length === 0 && q9.unparsed.some(u => /ZQ7/.test(u.reason)) && !q9.unassignedDays.some(d => d.date === "2027-01-09"), `unparsed=${q9.unparsed.length} unassigned=${JSON.stringify(q9.unassignedDays)}`);
const q9b = parseRoster("04-Dec-26 Normal annual leave 00:01-00:00");
check("Q9b 'Normal annual leave' sin LV es vacaciones de día completo", q9b.events.some(e => e.code === "LEAVE" && e.isAllDay) && q9b.unparsed.length === 0);
const q9c = parseRoster("15-Dec-26");
check("Q9c día en blanco sigue siendo 'sin asignación', sin aviso falso", q9c.events.length === 0 && q9c.unparsed.length === 0 && q9c.unassignedDays.some(d => d.date === "2026-12-15"));

// --- 6) Aeropuertos nuevos de la red de Emirates ---
const ktm = parseRoster("15-Jan-27 123 DXB 09:00 KTM 14:30");
check("KTM en la tabla: EK123 05:00Z -> 08:45Z (Katmandú +5:45)", iso(flights(ktm)["EK123"]?.depUTC) === "2027-01-15T05:00:00.000Z" && iso(flights(ktm)["EK123"]?.arrUTC) === "2027-01-15T08:45:00.000Z", `${iso(flights(ktm)["EK123"]?.depUTC)} -> ${iso(flights(ktm)["EK123"]?.arrUTC)}`);
const nap = parseRoster("15-Jan-27 123 DXB 09:00 NAP 12:40");
check("NAP en la tabla (Nápoles, Europe/Rome)", flights(nap)["EK123"] && iso(flights(nap)["EK123"].arrUTC) === "2027-01-15T11:40:00.000Z", iso(flights(nap)["EK123"]?.arrUTC));

// --- 7) Marcador, service worker y limpieza ---
const bm = readFileSync("/home/hatch/workspace/rostercal-mejorado/bookmarklet.js", "utf8");
check("Marcador: la copia del portapapeles se espera (async/await)", /async function/.test(bm) && /await navigator\.clipboard\.writeText/.test(bm));
const ui = readFileSync("/home/hatch/workspace/rostercal-mejorado/ui.js", "utf8");
check("ui.js usa el mismo marcador que bookmarklet.js", ui.includes(bm.trim().split("\n").pop()));
const sw = readFileSync("/home/hatch/workspace/rostercal-mejorado/sw.js", "utf8");
check("sw.js versión de caché v3.27", sw.includes("rostercal-v3.27"));
check("sw.js solo devuelve index.html en navegaciones, no para un icono", sw.includes('mode === "navigate"'));
check("sw.js sigue cacheando los iconos PNG", sw.includes('"./icon-180.png"') && sw.includes('"./icon-192.png"') && sw.includes('"./icon-512.png"'));
const gi = readFileSync("/home/hatch/workspace/rostercal-mejorado/.gitignore", "utf8");
check(".gitignore excluye test-output.ics (se genera al probar)", gi.includes("test-output.ics"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js"]) {
  const src = readFileSync(`/home/hatch/workspace/rostercal-mejorado/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}

// --- 8) El .ics de ejemplo se regeneró con la v3.2 (fines de servicio) ---
const ics = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
check("ICS de ejemplo: EK185 termina 12:20Z (fin de servicio)", /DTSTART:20261213T024500Z\r\nDTEND:20261213T122000Z/.test(ics));
check("ICS de ejemplo: EK186 termina 21:30Z (fin de servicio 01:30 DXB)", /DTSTART:20261214T132500Z\r\nDTEND:20261214T213000Z/.test(ics));
check("ICS de ejemplo: EK215 termina 22:44Z (fin de servicio 14:44 LAX)", /DTEND:20261130T224400Z/.test(ics));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 3 PASAN" : `\n${failures} PRUEBAS DEL CICLO 3 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
