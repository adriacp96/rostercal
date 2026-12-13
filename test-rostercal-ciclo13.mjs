// Ciclo 13 — pruebas del parser (v3.27).
// Fallo real cazado con una sonda de 17 formatos que la v3.11 no había
// visto (7 pasaban, 8 fallaban, 2 eran errores de mi propia sonda):
// las horas en formato de 12 h ("08:15 PM", "8:15pm", "08:15 a. m.",
// "8 PM") hacían que el vuelo se perdiera: el día quedaba como
// "parece un vuelo" (avisado, pero sin importar nada). El propio motivo
// de "parece un vuelo" ya mencionaba AM/PM como posible causa, pero el
// formato no se leía. Ahora se convierte a 24 h al normalizar el texto
// (normalizeAmPm), antes de que el parser lo vea: "12:00 AM" es
// medianoche (00:00) y "12:00 PM" es mediodía (12:00); "15:30 PM" no
// se toca (15 no es una hora de 12 h, se lee como 24 h); "DAY 1 (AM)"
// no se toca (no hay hora delante); "185 PM" no se lee como la hora
// "85 PM". Dos pines antiguos de los ciclos 10 y 11 fijaban que el
// AM/PM NO se leyera; se actualizaron al nuevo comportamiento (eran
// pins de la versión anterior, no regresiones).
// Además: la interfaz anuncia el resultado a los lectores de pantalla
// (aria-live en el resumen y en los avisos).
import { parseRoster, generateICS } from "./app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const OPTS = { defaultYear: 2026, defaultMonth: 11 };
const fl = (r) => r.events.filter((e) => e.kind === "flight");
const fnum = (r, n) => fl(r).find((e) => e.flightNum === n);

// --- 1. AM/PM con espacio ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 PM BCN 12:50 AM", OPTS);
  check("AM/PM: EK185 se importa", !!fnum(r, "EK185"), JSON.stringify(r.unparsed));
  check("AM/PM: salida 20:15 DXB = 16:15Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T16:15:00.000Z", fnum(r, "EK185")?.depUTC.toISOString());
  check("AM/PM: llegada 00:50 BCN 14 dic = 23:50Z 13 dic", fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T23:50:00.000Z", fnum(r, "EK185")?.arrUTC.toISOString());
  check("AM/PM: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed));
}
// --- 2. AM/PM pegado y en minúsculas ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 8:15pm BCN 12:50am", OPTS);
  check("AM/PM pegado (8:15pm): EK185 16:15Z→23:50Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T16:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T23:50:00.000Z", JSON.stringify(r.unparsed));
}
// --- 3. 12 AM = medianoche, 12 PM = mediodía ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 12:15 PM BCN 12:50 AM", OPTS);
  check("12 PM = 12:15 DXB (08:15Z)", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T08:15:00.000Z", fnum(r, "EK185")?.depUTC.toISOString());
  check("12 AM = 00:50 BCN 14 dic (23:50Z 13 dic)", fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T23:50:00.000Z", fnum(r, "EK185")?.arrUTC.toISOString());
}
{
  const r = parseRoster("13-Dec-26 EK185 DXB 12:00 AM BCN 04:30 AM", OPTS);
  check("12:00 AM salida = 20:00Z 12 dic", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-12T20:00:00.000Z", fnum(r, "EK185")?.depUTC.toISOString());
  check("04:30 AM llegada = 03:30Z 13 dic", fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T03:30:00.000Z", fnum(r, "EK185")?.arrUTC.toISOString());
}
// --- 4. "a. m." / "p. m." con puntos (el punto final no se cuelga) ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 a. m. BCN 12:50 p. m.", OPTS);
  check("a. m. / p. m. con puntos: 04:15Z→11:50Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", JSON.stringify(r.unparsed));
}
// --- 5. Sin minutos: "8 PM" ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 8 PM BCN 12:50 AM", OPTS);
  check("8 PM sin minutos: salida 20:00 DXB = 16:00Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T16:00:00.000Z", fnum(r, "EK185")?.depUTC.toISOString());
  check("8 PM sin minutos: llegada 00:50 BCN = 23:50Z", fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T23:50:00.000Z", fnum(r, "EK185")?.arrUTC.toISOString());
}
// --- 6. Report y duty con AM/PM ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 08:15 PM BCN 12:50 AM Report 06:45 PM", OPTS);
  check("report 06:45 PM: el evento empieza 14:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T14:45:00.000Z", fnum(r, "EK185")?.startUtc.toISOString());
}
{
  const r = parseRoster("16-Dec-26 CBT 08:00 AM - 12:00 PM", OPTS);
  check("CBT 08:00 AM-12:00 PM: 04:00Z→08:00Z", r.events[0]?.startUtc.toISOString() === "2026-12-16T04:00:00.000Z" && r.events[0]?.endUtc.toISOString() === "2026-12-16T08:00:00.000Z", JSON.stringify(r.events.map((e) => e.startUtc?.toISOString())));
}
{
  const r = parseRoster("13-Dec-26 SBY 08:00 PM - 02:00 AM", OPTS);
  check("SBY 08:00 PM-02:00 AM cruza la medianoche: 16:00Z→22:00Z", r.events[0]?.startUtc.toISOString() === "2026-12-13T16:00:00.000Z" && r.events[0]?.endUtc.toISOString() === "2026-12-13T22:00:00.000Z", JSON.stringify(r.events.map((e) => [e.startUtc?.toISOString(), e.endUtc?.toISOString()])));
}
// --- 7. Etiquetado (Departure/Report) con PM ---
{
  const r = parseRoster("Your flight EK185\nDeparture: 13 Dec 2026, 08:15 PM Dubai (DXB)\nArrival: 13 Dec 2026, 12:50 AM Barcelona (BCN)\nReport: 06:45 PM", OPTS);
  check("Departure 08:15 PM etiquetado: 16:15Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T16:15:00.000Z", JSON.stringify(r.unparsed));
  check("Report 06:45 PM etiquetado: empieza 14:45Z", fnum(r, "EK185")?.startUtc.toISOString() === "2026-12-13T14:45:00.000Z", fnum(r, "EK185")?.startUtc.toISOString());
}
// --- 8. Correo en lenguaje natural con PM: sigue avisando, sin inventar ---
{
  const r = parseRoster("Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 PM and arrives at 12:50 AM.", OPTS);
  check("correo natural con PM: 0 eventos, avisa que parece un vuelo", r.events.length === 0 && r.unparsed.length >= 1 && /parece un vuelo/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
  check("correo natural con PM: el motivo ya no culpa al AM/PM", !/AM\/PM/.test(r.unparsed.map((u) => u.reason).join(" ")), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
// --- 9. Guardas: lo que NO debe cambiar ---
{
  const r = parseRoster("13-Dec-26 EK185 DXB 15:30 PM BCN 19:00", OPTS);
  check("\"15:30 PM\" se lee como 24 h (11:30Z), no como 03:30", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T11:30:00.000Z", fnum(r, "EK185")?.depUTC.toISOString());
}
{
  const r = parseRoster("13-Dec-26 185 PM DXB 08:15 BCN 12:50", OPTS);
  // "185 PM" no es un formato real (el "PM" cuelga del número, no de
  // una hora): no se lee como la hora "85 PM" ni se inventa nada; el
  // día queda avisado como "parece un vuelo", que es lo seguro.
  check("\"185 PM\" no se lee como hora ni se inventa: avisa", r.events.length === 0 && r.unparsed.length >= 1 && /parece un vuelo/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
}
{
  const r = parseRoster("16-Dec-26 AJA1 ART OF SERVICE - BUSINESS CLASS DAY 1 (AM) 06:45-15:30", OPTS);
  const t = r.events.find((e) => e.date === "2026-12-16" && e.category === "training");
  check("AJA1 con (AM) no se desplaza: 02:45Z", t?.startUtc.toISOString() === "2026-12-16T02:45:00.000Z", t?.startUtc.toISOString());
}
{
  const r = parseRoster("16-Dec-26 AJA1 ART OF SERVICE - BUSINESS CLASS DAY 1 (PM) 13:00-21:30", OPTS);
  const t = r.events.find((e) => e.date === "2026-12-16" && e.category === "training");
  check("AJA1 con (PM) 13:00-21:30 no se desplaza: 09:00Z", t?.startUtc.toISOString() === "2026-12-16T09:00:00.000Z", t?.startUtc.toISOString());
}
{
  const r = parseRoster("16-Dec-26 AJA1 ART OF SERVICE DAY 1 (AM)", OPTS);
  check("AJA1 (AM) sin horas: no se inventa una hora a la 1 AM", !r.events.some((e) => e.startUtc?.toISOString() === "2026-12-15T21:00:00.000Z"), JSON.stringify(r.events.map((e) => e.startUtc?.toISOString())));
}
// --- 10. Diciembre 2026 sigue exacto y el .ics es válido ---
{
  const txt = (await import("node:fs")).readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const r = parseRoster(txt, OPTS);
  check("Diciembre: EK185 04:15Z→11:50Z", fnum(r, "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && fnum(r, "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
  check("Diciembre: EK186 llega 21:00Z", fnum(r, "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
  check("Diciembre: 15, 20 y 24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(r.events);
  check("ICS generado: CRLF, máx. 75 octetos por línea, 24 eventos", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length)) <= 75);
  check("ICS generado: PRODID v3.27", ics.includes("PRODID:-//RosterCal v3.27//"));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 13 PASAN" : `\n${failures} PRUEBAS DEL CICLO 13 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
