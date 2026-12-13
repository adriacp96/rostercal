// Edge-case tests for RosterCal v3 (my own code only).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const iso = (d) => (d ? d.toISOString() : "null");

// 1. DST: Londres en julio es BST (+1), en enero GMT (+0)
{
  const r = parseRoster("15-Jul-27 06:00 EK001 DXB 07:45 LHR 12:15\n16-Jul-27 XX Day Off 00:01-00:00");
  const f = r.events.find((e) => e.flightNum === "EK1"); // "EK001" se normaliza a EK1 (ciclo 5)
  check("LHR verano: salida 03:45Z", f && iso(f.depUTC) === "2027-07-15T03:45:00.000Z", iso(f?.depUTC));
  check("LHR verano: llegada 11:15Z (BST +1)", f && iso(f.arrUTC) === "2027-07-15T11:15:00.000Z", iso(f?.arrUTC));
  const r2 = parseRoster("15-Jan-27 06:00 EK001 DXB 07:45 LHR 11:45");
  const f2 = r2.events.find((e) => e.flightNum === "EK1"); // "EK001" se normaliza a EK1 (ciclo 5)
  check("LHR invierno: llegada 11:45Z (GMT)", f2 && iso(f2.arrUTC) === "2027-01-15T11:45:00.000Z", iso(f2?.arrUTC));
}
// 2. Sídney: enero +11 (DST), julio +10
{
  const r = parseRoster("10-Jan-27 EK414 DXB 10:00 SYD 06:00");
  const f = r.events.find((e) => e.flightNum === "EK414");
  // dep 10:00 DXB = 06:00Z 10 Jan; arr 06:00 SYD 11 Jan = 19:00Z 10 Jan; dur 13h
  check("SYD enero DST: llegada 19:00Z 10 ene", f && iso(f.arrUTC) === "2027-01-10T19:00:00.000Z", iso(f?.arrUTC));
  const r2 = parseRoster("10-Jul-27 EK414 DXB 10:00 SYD 06:00");
  const f2 = r2.events.find((e) => e.flightNum === "EK414");
  check("SYD julio: llegada 20:00Z 10 jul", f2 && iso(f2.arrUTC) === "2027-07-10T20:00:00.000Z", iso(f2?.arrUTC));
}
// 3. Standby sin horas: no se inventa fin; NPA no es libre; formación sin horas: no interpretada
{
  const r = parseRoster("05-Feb-27 S17 Standby\n06-Feb-27 NPA No Planned Assignment\n07-Feb-27 C511 SEP Recurrent\n08-Feb-27 XX Day Off 00:01-00:00");
  const sby = r.events.find((e) => e.code === "S17");
  check("S17: evento de día completo, sin hora de fin inventada", !!sby && sby.isAllDay);
  check("NPA: NO genera día libre", !r.events.some((e) => e.date === "2027-02-06" && e.category === "off"));
  check("NPA: queda como sin asignación", r.unassignedDays.some((d) => d.date === "2027-02-06"));
  check("C511 sin horas: no interpretado, sin 08:00-16:00 inventadas", r.unparsed.some((u) => u.reason.includes("C511")) && !r.events.some((e) => e.code === "C511"));
  check("XX 8 feb sí es libre", r.events.some((e) => e.date === "2027-02-08" && e.code === "XX"));
}
// 4. Aeropuerto desconocido: no se asume Dubái
{
  const r = parseRoster("10-Mar-27 EK999 DXB 08:00 XYZ 12:00");
  check("XYZ desconocido: sin evento de vuelo", !r.events.some((e) => e.flightNum === "EK999"));
  check("XYZ desconocido: marcado como no interpretado", r.unparsed.length > 0);
  check("XYZ en unknownAirports", r.unknownAirports.includes("XYZ"));
}
// 5. Pegado con tabuladores (vista Print real)
{
  const r = parseRoster("13-Dec-26\t06:45\t185\tDXB\t08:15\tBCN\t12:50\t07:35\t13:20");
  const f = r.events.find((e) => e.flightNum === "EK185");
  check("Tabs: EK185 se interpreta", !!f && iso(f.depUTC) === "2026-12-13T04:15:00.000Z", iso(f?.depUTC));
}
// 6. Duplicado: mismo vuelo pegado dos veces -> un solo evento
{
  const r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50\n13-Dec-26 06:45 185 DXB 08:15 BCN 12:50");
  check("Duplicado: 1 solo EK185", r.events.filter((e) => e.flightNum === "EK185").length === 1);
}
// 7. Texto vacío / sin fechas
{
  const r = parseRoster("hola, esto no es un roster");
  check("Sin fechas: 0 eventos y mensaje claro", r.events.length === 0 && r.unparsed.length === 1);
}
// 8. Vuelo que sale pasada la medianoche con report el día anterior
// (la fila del roster es del 26, día de salida; el report es 23:30 del 25)
{
  const r = parseRoster("26-Dec-26 23:30 EK999 DXB 00:30 LHR 04:30");
  const f = r.events.find((e) => e.flightNum === "EK999");
  // rep 23:30 25 dic DXB = 19:30Z 25 dic; dep 00:30 26 dic = 20:30Z 25 dic
  check("Report día anterior: empieza 19:30Z 25 dic", f && iso(f.startUtc) === "2026-12-25T19:30:00.000Z", iso(f?.startUtc));
}
console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE CASOS BORDE PASAN" : `\n${failures} PRUEBAS FALLAN`);
process.exit(failures === 0 ? 0 : 1);
