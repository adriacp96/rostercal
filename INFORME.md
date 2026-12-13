# RosterCal v3 — Informe de auditoría y mejora

**Fecha:** 12–13 dic 2026 (noche, mientras la usuaria duerme) · **Repo original:** `adriacp96/rostercal`, rama `main` · **Entrega:** reescritura completa en `~/workspace/rostercal-mejorado/` (no se hizo push a `main`; ver §8)

**Regla de la usuaria:** “Toca lo que quieras. Debe quedar súper profesional y que funcione a la perfección.” + “Hasta que no te diga basta no pares de perfeccionarla.” + “Ve probándola tú mismo y ve perfeccionándola. No me esperes.”

Este informe es el progreso de la versión 3. El trabajo no se da por terminado: quedan las pruebas en iPhone real (§7).

---

## 1. Lo que estaba bien en la v2 (se conserva la idea)

- Parser con conversión DST-aware por `Intl` (dos pasadas) — la idea era correcta.
- UID determinista por vuelo+fecha, para reimportar sin duplicar.
- Layovers/turnarounds automáticos entre vuelos consecutivos.
- Tabla de 145+ aeropuertos con zona IANA.
- Bookmarklet “Magic Roster” para copiar desde la vista Print.
- Vista previa en lista y en mes, y modo “Magic” en overlay.

## 2. Problemas encontrados (con ejemplos concretos)

### Crítico — Privacidad: la app subía cada roster a un servidor externo
- `app.js` contenía un `SupabaseLogger` que, en cada parseo, enviaba por POST a una base de datos Supabase externa: el número de staff, cada código de evento, origen/destino, horas UTC y el texto crudo del roster. Y lo hacía siempre, sin pedir permiso y sin ningún interruptor.
- Eso contradice el distintivo “🔒 100% Client-Side Private” de la propia interfaz y el README (“Your schedule and personal data are never uploaded”).
- El `dashboard.html` leía esa base de datos y mostraba **los rosters de todas las personas que usaban la app** (búsqueda por Staff No., por mes, con borrado masivo “Reset All”).
- **La contraseña del “Admin Portal” estaba escrita en el propio `index.html`**, en JavaScript visible para cualquiera que abra el código fuente. Cualquiera podía entrar al panel y ver/borrar rosters ajenos.
- **Arreglo v3:** eliminado Supabase por completo (código, claves y `dashboard.html`). Cero llamadas de red en toda la app. Sin panel de admin. Sin recoger nada.

### Crítico — AJA1/AJA2 no existían
- `event_codes.js` tenía AYA1/AYA2 (Economy) pero **no AJA1/AJA2 (Business)** — justo la formación real del 16–17 dic 2026 (“ART OF SERVICE - BUSINESS CLASS”). Caían en el fallback genérico y, si el texto no traía horas claras, se les ponían **08:00–16:00 inventadas**.
- **Arreglo v3:** AJA1/AJA2 (y patrón `AJA\d`) añadidos, con sus títulos correctos.

### Grave — Se inventaban horas
- Formación/standby sin horas en el texto → **08:00–16:00** (formación) o **04:00–16:00** (standby) inventadas.
- Standby S12 → fin = inicio + 8 h inventado. SQA0030 → 00:00–08:00 (la hora real es 00:30, y el fin se desconocía).
- Descripción de vuelo: si no se conocía el avión, ponía **“Equipment: A380”** siempre. El EK185 es un B777-300ER.
- **Arreglo v3:** sin horas en el texto, no hay evento con horas: o evento de día completo con la hora de inicio en la descripción, o tramo marcado como no interpretado. El avión solo aparece si se conoce (en esta versión, nunca se inventa).

### Grave — El parser dependía de un formato que la vista Print no garantiza
- `parseRawText` exigía marcadores de día del tipo `01 Mon` (día + weekday). Si el pegado venía en formato tabular (`13-Dec-26 06:45 185 DXB 08:15 BCN 12:50`), sin weekday, **devolvía 0 eventos**.
- **Cazado en pruebas (v3, primera ronda):** mi primer regex de fechas tragaba horas como fechas — `14:44\n01-Dec-26` se leía como día 44, mes 01; `15:30 DXB 01:00` como día 30, mes 01. Resultado: el EK216 caía en febrero y los días XX/LV del 4–12 dic desaparecían. Corregido: el separador de fecha nunca puede ser un salto de línea, el mes numérico exige `-` o `/`, y una fecha nunca va precedida de dígito o `:`.
- El encabezado `01-Dec-26 to 31-Dec-26` creaba días duplicados (01 y 31 dic dos veces). Corregido fusionando por fecha.
- **Arreglo v3:** parser nuevo que acepta `13-Dec-26`, `13 Dec 2026`, `13/12/2026`, `2026-12-13`, `Sun 13 Dec 26` y tabuladores, y que ignora el encabezado de rango.

### Grave — “Sin asignación” tratado como día libre
- El código `NPA` (“No Planned Assignment”) estaba en `event_codes.js` como `off / isAllDay`. Y `RW` (“Return to Work”) también como libre. Una tripulante podía creer que libraba un día en el que estaba disponible para asignación.
- **Arreglo v3:** NPA y AVD son categoría `unassigned`: no generan evento de libre, solo aparecen en la vista previa como “días sin asignación” para revisarlos.

### Medio — .ics con plegado incorrecto
- `foldLine` cortaba a 70 **caracteres** (no 75 **octetos**), sin descontar el espacio de continuación, y podía partir caracteres UTF-8 (emojis, acentos). Descripciones largas con emojis podían superar el límite RFC 5545 y romperse en algunos calendarios.
- El archivo no terminaba en CRLF.
- `SEQUENCE` cambiaba en cada exportación (segundos desde 2023): reimportar el mismo mes podía comportarse de forma distinta según la app.
- Alarma de 2 h en **todos** los eventos, incluidos días libres y vacaciones: sonaría a las 22:00 del día anterior.
- **Arreglo v3:** plegado por bytes UTF-8 (75 octetos, 74 en continuación, sin partir caracteres), CRLF final, `SEQUENCE:1` fijo, alarma solo en vuelos (3 h antes del report).

### Medio — iOS / PWA
- Tailwind por CDN: sin conexión la app perdía los estilos, y cada carga contactaba con un servidor externo. El service worker solo cacheaba el origen, no el CDN.
- `manifest.json` con un solo icono de 512 px (sin 192 ni 180 para iOS), sin `apple-touch-icon` PNG.
- Exportar solo por descarga (`<a download>`): en Safari de iPhone ese atributo se ignora y el .ics se abre como texto. No había Web Share API.
- Texto de 10–11 px, botones pequeños, y la app solo en inglés (la usuaria y gran parte de la tripulación hispanohablante usan español).
- `localStorage` con `JSON.parse` sin `try/catch`: unas preferencias corruptas tumbaban la app al arrancar.
- Nombre de calendario editable: cambiarlo creaba otro calendario y duplicaba al reimportar.
- **Arreglo v3:** CSS local (sin CDN), iconos PNG 180/192/512 generados (12 KB en total, antes 815 KB solo el icono), Web Share API con descarga como plan B, interfaz en español, texto ≥16 px en campos (evita el zoom de iOS), botones de 48–56 px, `localStorage` eliminado, nombre de calendario fijo “Emirates Roster”.

### Menor — Otros
- Un vuelo con report a las 23:30 para una salida a las 00:30 del día siguiente no se resolvía (el report se descartaba). Corregido y probado.
- Report y vuelo eran dos eventos solapados. Ahora es **un evento por tramo** (empieza al report, termina al fin de servicio o a la llegada).
- Peso: el repo pesaba 2,8 MB (un GIF de 1,1 MB, PNGs de 815/531 KB). La v3 pesa ~144 KB en total.
- El layover terminaba a la salida del siguiente vuelo, solapando con su report. Ahora termina al report del siguiente vuelo.

## 3. Qué se hizo en la v3 (reescritura)

Se reescribió la app desde cero, en español, con los mismos objetivos pero sin arrastrar los defectos. No se copió el código antiguo: se leyó para auditarlo y se escribió uno nuevo.

| Archivo | Contenido |
|---|---|
| `index.html` | App en español, móvil primero, sin recursos externos |
| `ui.js` | Pegar (portapapeles o manual) → vista previa → compartir/descargar .ics; botón de ejemplo; `?roster=…` para Atajo de iOS |
| `app.js` | Parser v2 + generador .ics RFC 5545 (fold por bytes, CRLF, UID estable) |
| `airports.js` | ~150 aeropuertos → zona IANA (la conversión nunca usa offset fijo) |
| `event_codes.js` | Códigos completos, con AJA1/2, NPA como “sin asignación”, patrones para códigos nuevos |
| `styles.css` | CSS local, accesible, `prefers-reduced-motion` |
| `manifest.json`, `sw.js`, `icon.svg`, `icon-180/192/512.png` | PWA offline-first, solo origen |
| `bookmarklet.js` | Marcador para copiar el roster desde la vista Print |
| `test-roster-dic2026.txt` | Roster de diciembre 2026 en formato Print |
| `test-rostercal.mjs`, `test-rostercal-edge.mjs` | Pruebas automáticas (Node) |
| `roster-ejemplo-dic2026.ics` | .ics generado con diciembre 2026 |

Flujo nuevo (1 toque): **Pegar roster y generar → Importar al calendario**. El parseo, los husos, el .ics y los avisos van por dentro. La vista previa muestra fecha, evento, inicio/fin en Dubái + UTC, los tramos sin interpretar (con el motivo) y los días sin asignación.

## 4. Pruebas realizadas (mis propias pruebas, sin esperar a la usuaria)

Se probó el código nuevo que escribí, no el código antiguo (el repo clonado solo se leyó, nunca se ejecutó). 57 comprobaciones, 0 fallos:

```bash
node test-rostercal.mjs       # 40 PASS — diciembre 2026
node test-rostercal-edge.mjs  # 17 PASS — casos borde
```

### Diciembre 2026 (vuelos verificados en el roster real)
| Vuelo | Esperado (UTC) | Resultado |
|---|---|---|
| EK215 DXB→LAX 30 nov | 04:45Z → 22:14Z (17:29, mismo día calendario) | ✓ |
| EK216 LAX→DXB 2 dic | 00:03Z 3 dic → 16:02Z 3 dic | ✓ |
| EK185 DXB→BCN 13 dic | 04:15Z → 11:50Z | ✓ |
| EK186 BCN→DXB 14 dic | 14:30Z → 21:00Z (llegada 01:00 DXB 15 dic) | ✓ |
| EK220 MCO→DXB 27 dic | 01:20Z 28 dic → 15:10Z 28 dic | ✓ |
| EK188 BCN→DXB 1 ene | 19:40Z 1 ene 2027 → 02:10Z 2 ene 2027 (cruce de año) | ✓ |
| EK185 empieza al report | 02:45Z (06:45 DXB) | ✓ |
| AJA1 16 dic | 02:45Z → 11:30Z | ✓ |
| AJA2 17 dic | 03:00Z → 11:30Z | ✓ |

- 8 días XX y 6 días LV como eventos de día completo. ✓
- Días en blanco 15, 20, 24 dic: **sin evento**. El 01 dic queda cubierto por el layover de LAX (48:21) y no se lista como sin asignación. ✓
- EK538, EK566, EK219, EK187 (sin hora de llegada en los datos vistos): **no se inventan**, quedan como no interpretados con el motivo. ✓
- Layovers LAX (48:21) y BCN (25:35) generados. ✓
- .ics: 24 eventos, CRLF, 0 LF sueltos, máx. 75 octetos por línea, UID únicos, alarma solo en los 6 vuelos, sin “A380” inventado, sin URLs externas. ✓

### Casos borde
- Londres en julio (BST +1) vs enero (GMT): horas correctas en ambos. Sídney en enero (+11 DST) vs julio (+10). ✓
- Standby S17 sin horas: día completo, sin fin inventado. NPA: no es libre. Formación C511 sin horas: no interpretada. ✓
- Aeropuerto desconocido (XYZ): sin evento, marcado, sin asumir Dubái. ✓
- Pegado con tabuladores, vuelo duplicado (1 solo evento), texto sin fechas (mensaje claro), report 23:30 para salida 00:30 del día siguiente. ✓

### Ciclos de corrección durante las pruebas
1. El regex de fechas tragaba horas como fechas (EK216 en febrero, días XX/LV perdidos) → reescrito con separadores estrictos.
2. El encabezado de rango duplicaba días → fusión por fecha.
3. Los vuelos sin llegada se marcaban como “sin asignación” → detección de vuelo incompleto con motivo.
4. El report del día anterior se descartaba → corrección de diferencia con vuelta de día.
5. Un bug de UI (`$("preview tbody")` no es un ID) → `querySelector`.

También verificado: sintaxis de los 4 JS (`node --check`), `manifest.json` válido, todos los IDs que usa `ui.js` existen en `index.html`, y **ningún archivo nuevo contiene “supabase”, “tailwind”, URLs externas ni credenciales**.

## 5. Cómo probar la v3 en el teléfono (1–2 pasos)

1. Abre `index.html` (o la página publicada) en Safari, pulsa **“Probar con diciembre 2026”** y luego **“Importar al calendario”**. Comprueba el EK215 del 30 de noviembre y el EK186 del 14–15 de diciembre.
2. Con tu roster real: en el portal pulsa **Print/email**, copia el texto, abre RosterCal y pulsa **“Pegar roster y generar”** → **“Importar al calendario”**. Revisa los tramos “sin interpretar” antes de importar.

Para instalarla: Safari → Compartir → **Añadir a pantalla de inicio**. Después funciona sin conexión.

## 6. Lo que NO se hizo (y por qué)

- **No se hizo push a `main` ni se creó el PR todavía.** La tarea pedía no hacer push directo a `main`. La v3 está lista en `~/workspace/rostercal-mejorado/` para revisarla y, desde ahí, crear una rama `rostercal-v3` y el pull request (el agente principal tiene la conexión de GitHub). No se tocó el repo remoto.
- **No se ejecutó el código antiguo.** El clon de `adriacp96/rostercal` solo se leyó con el visor de archivos. La v3 se escribió y se probó por separado. Si alguien quiere comparar el comportamiento antiguo, que lo haga en un entorno aislado.
- **No se incluyeron las imágenes originales** (815 KB, 531 KB, GIF de 1,1 MB). Se sustituyeron por iconos PNG generados de 3–12 KB.

## 7. Pendiente (no bloquea, pero hay que probarlo en un iPhone real)

1. **Portapapeles y hoja Compartir en iOS real:** en el sandbox no se pueden probar `navigator.clipboard.readText()` ni `navigator.share({files})`. La app tiene los dos planes B funcionando (pegado manual y descarga del .ics → Archivos → Añadir todo).
2. **Primer pegado real de un mes completo:** el orden de columnas al copiar la tabla Print puede variar; la lista de “sin interpretar” lo mostrará en segundos.
3. **Completar llegadas** de EK538/EK566/EK219/EK187 y hoteles desde cada página Trip, y códigos nuevos que aparezcan en otros meses (el parser ya acepta patrones nuevos, pero sin ejemplo real).
4. **Publicar en GitHub Pages** y probar la instalación PWA (icono en pantalla de inicio, offline).
5. **Revisar con la usuaria** si prefiere que el evento de vuelo empiece al report (v3) o a la salida, con un evento de report separado (v2). La v3 lo deja claro en la vista previa.

## 8. Para el agente principal (siguiente paso sugerido)

1. Crear la rama `rostercal-v3` en `adriacp96/rostercal` y subir el contenido de `~/workspace/rostercal-mejorado/` (sin `test-output.ics`, que ya no está).
2. Abrir el pull request contra `main` con este informe como descripción, marcando como **cambio que rompe la compatibilidad en privacidad**: se elimina Supabase y el panel de admin; quien dependiera de ese panel dejará de recibir datos (que es justo lo que se quiere).
3. Avisar a la usuaria de que **rote/revoque la clave de Supabase** del proyecto antiguo y de que la contraseña de admin antigua ya no existe en el código (pero si ese panel sigue publicado en GitHub Pages, sigue siendo accesible hasta que se actualice el despliegue).
4. Publicar la v3 en GitHub Pages y pasarle el enlace a la usuaria para la prueba en 2 pasos del §5.

## 9. Ciclo 2 (misma noche) — lo que se encontró probando más

La v3 ya no se dio por terminada: se siguió probando y se cazaron dos cosas más.

### 9.1 Bug real: un día con dos tramos solo avisaba del primero
- En un turnaround, la vista Print trae los dos tramos en la misma fila del día (21 dic: 566 DXB 13:35 BLR y 567 BLR 20:20 DXB). El parser agrupaba el día en un solo bloque y la detección de “vuelo incompleto” usaba `match()` sin `/g`: solo avisaba del primer tramo. El segundo desaparecía de la vista previa sin avisar, y si un día tenía un tramo completo y otro incompleto, el incompleto se perdía del todo (el código hacía `continue` tras los completos).
- **Arreglo:** `findIncompleteFlights()` busca TODOS los incompletos del bloque y cada uno sale en “sin interpretar” con su propia línea, no con todo el bloque. Probado con 566/567, 538/539 y con un día mixto (EK185 completo + EK999 incompleto).
- Además, el comentario de `app.js` mencionaba la palabra “Supabase” (para decir que no se usa). Se reescribió para que un grep de privacidad salga limpio de verdad.

### 9.2 Bug real: los iconos PNG no se cacheaban offline
- `sw.js` no incluía `icon-180/192/512.png` en `ASSETS`: en iOS, tras instalar la app, el icono de pantalla de inicio podía no estar disponible sin conexión. **Arreglo:** añadidos a la caché y versión `rostercal-v3.1`.

### 9.3 Pruebas nuevas del ciclo 2 (32 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo2.mjs  # 32 PASS — tabs, LLV, vueltas sin llegada, mixto, sw.js, privacidad
```
- Pegado tabular con `\t` y fila de encabezado: EK185/EK186 con las mismas horas UTC, XX y AJA1 correctos, 15 dic sin evento, EK538 no interpretado.
- Noviembre 2026 real: LLV 1–2 nov como días libres de día completo.
- Vueltas sin llegada (EK539, EK567): 4 tramos no interpretados, ninguno inventado.
- Total acumulado: **89 comprobaciones (40 + 17 + 32), 0 fallos.**

### 9.4 Publicación — BLOQUEADA por un permiso de GitHub, no por el código
- GitHub Pages ya sirve la v2 en https://adriacp96.github.io/rostercal/ (verificado: muestra la app antigua). Al fusionar el PR, esa misma URL servirá la v3.
- La creación de la rama `rostercal-v3` por la API devolvió **403 “Resource not accessible by integration”**: la app de GitHub “Meta Muse AI” no tiene acceso de escritura a `adriacp96/rostercal` (no está instalada en ese repo o no tiene el repo seleccionado). Las lecturas funcionan; solo fallan las escrituras.
- **Para desbloquearlo, la usuaria (dueña del repo) debe abrir** https://github.com/apps/meta-muse-ai/installations/new **e instalar la app en `rostercal` con acceso de escritura.** Sin ese paso, ni la rama ni el PR ni la publicación se pueden hacer desde aquí. La usuaria ya dio permiso total para publicar (“Publica sin pedirme permiso”, “Control total”), así que en cuanto complete la instalación, el PR se puede crear sin volver a preguntar.
- Mientras tanto, el contenido del PR está listo en `~/workspace/rostercal-mejorado/` (v3.1, 89 pruebas en verde) y la descripción del PR es este mismo informe.

## 10. Ciclo 3 (misma noche) — v3.2: fallos reales cazados con pegados en formatos distintos

La v3.1 tampoco se dio por terminada. Se probó el parser con pegados reales de la vista Print en formatos que la v3.1 no había visto, y se cazaron **7 fallos reales** (ninguno inventado: todos reproducidos con texto de ejemplo antes de arreglarlos).

### 10.1 Crítico — El año se comía el número de vuelo
- `"13 Dec 185 DXB 08:15 BCN 12:50"` (fecha sin año, con espacio): el regex de fechas aceptaba años de 3 cifras y se tragaba el **185** del vuelo como si fuera el año 185. El vuelo desaparecía del calendario **sin avisar** (0 eventos, 0 avisos). Con guion, `"13-Dec 185..."`, creaba el evento en el año 0185.
- **Arreglo:** el año, si viene, es exactamente 2 o 4 cifras y no puede ir seguido de otro dígito. Si no cuadra, no hay año y se hereda del contexto. Probado con `13 Dec 185`, `13-Dec 185`, `13 Dec 26 185` y `13 Dec 2026 185`.

### 10.2 Crítico — Una coincidencia falsa consumía la fila entera
- El regex de vuelos coincidía con `"13 DEC 185 DXB 08:15"` como si fuera el vuelo 13 (origen DEC, salida "185") y el `continue` posterior saltaba hasta el final de la fila: el vuelo real EK185, que venía después en el mismo texto, nunca se buscaba.
- **Arreglo:** guarda anti-falsos-positivos en la recogida de coincidencias: si el origen es un mes (JAN…DEC) o la hora no es válida, se rebobina el regex un carácter (`lastIndex = index + 1`) y se sigue buscando. El vuelo real ya no se pierde.

### 10.3 Grave — El fin de servicio del primer tramo se colaba como report del segundo
- En un turnaround en una sola fila (`566 DXB 13:35 BLR 17:35 … 18:05 567 BLR 20:20 DXB 23:00`), el EK567 empezaba a las 18:05 (fin de servicio del tramo anterior) en vez de a su salida de las 20:20, porque el report se buscaba en todo el texto anterior al vuelo.
- **Arreglo:** `extractFlights` ahora trabaja por segmentos: cada tramo solo mira el texto entre el tramo anterior y él (report) y entre él y el siguiente (fin de servicio). El report "posicional" (sin etiqueta) solo vale para el PRIMER tramo del día —la vista Print trae una sola columna Rep por día—; los siguientes solo aceptan un "Report" etiquetado en su segmento (formato Trip). Ahora: EK566 08:05Z–12:35Z, turnaround 12:35Z–14:50Z, EK567 14:50Z–19:30Z.

### 10.4 Grave — El fin de servicio sin etiqueta se ignoraba
- La fila `"… BCN 12:50 07:35 13:20"` terminaba el evento en la llegada (11:50Z) en vez de en el fin de servicio (12:20Z). Lo mismo en vuelos nocturnos (Q7: terminaba 03:45Z en vez de 04:15Z).
- **Arreglo:** fin de servicio posicional: la ÚLTIMA hora del segmento, interpretada en hora local de destino en la fecha de llegada, es el fin de servicio si cae entre la llegada y 3 h después. La duración, leída como hora, casi siempre cae antes de la llegada y la ventana la rechaza. El `.ics` de ejemplo se regeneró con los fines de servicio correctos (EK185 12:20Z, EK186 21:30Z, EK215 22:44Z).

### 10.5 Medio — Formatos de fecha que se rechazaban
- `"13/Dec/26"` no se reconocía como fecha: el roster entero se rechazaba. `"13 December 2026"` no capturaba el año (y `"13 January 2027"` caía en 2026).
- **Arreglo:** separador `/` aceptado entre día y mes, y meses completos en inglés (se toma por las 3 primeras letras, con el año capturado).

### 10.6 Medio — Standby sin dos puntos y códigos desconocidos
- `"SBY 0600-1800"` quedaba no interpretado: el rango de horas exigía los dos puntos.
- `"ZQ7 08:00-16:00"` (código que la app no conoce) se tragaba como "sin asignación", sin avisar.
- **Arreglo:** el rango acepta `0600-1800`; un día con rango de horas o con un token con pinta de código desconocido queda como **no interpretado** (con el motivo), nunca como libre ni como sin asignación. Y `"Normal annual leave"` sin LV ahora se reconoce como vacaciones (`LEAVE`, y `SICK` para bajas).

### 10.7 Menor — Marcador, botón de importar y service worker
- El marcador avisaba "Roster copiado" ANTES de que el portapapeles terminara (la promesa no se esperaba con `await`): podía mentir si el permiso fallaba. Arreglado en `bookmarklet.js` y en `ui.js` (el mismo código en los dos sitios).
- Con el cuadro vacío, "Generar" dejaba el `.ics` viejo listo para importar. Ahora se descarta y el botón se desactiva.
- El service worker devolvía `index.html` hasta para un icono que fallara. Ahora solo las navegaciones caen a `index.html`.
- Aeropuertos: 24 destinos de Emirates que faltaban (KTM, NAP, AYT, BJV, EVN, HER, TBS, TIA, GOT, LUX, BSL, STR, LJU, SPU, DBV, TIP, MPM, GBE, WDH, LLW, BWI, FLL, GOI, PNQ). Total: **173 aeropuertos**. Verificado: EK123 DXB→KTM 09:00→14:30 sale 05:00Z y llega 08:45Z (Katmandú +5:45).

### 10.8 Pruebas nuevas del ciclo 3 (46 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo3.mjs  # 46 PASS — año/vuelo, turnaround, fin de servicio,
                                #   fechas con barra y mes completo, SBY 0600, ZQ7,
                                #   marcador, sw.js, aeropuertos nuevos, .ics regenerado
```
- Total acumulado: **135 comprobaciones (40 + 17 + 32 + 46), 0 fallos.** Las 4 suites en verde tras los cambios.
- Verificado además: todos los IDs que usa `ui.js` existen en `index.html`, todos los archivos del `sw.js` existen, el `manifest.json` es válido, la app completa pesa ~99 KB (212 KB con pruebas) y **ningún archivo de código contiene "supabase" ni URLs externas**.
- El `.gitignore` nuevo excluye `test-output.ics` (se genera cada vez que corren las pruebas; no debe publicarse).

## 11. Publicación — manifiesto del PR (listo para cuando se desbloquee GitHub)

**NO reintentado en el ciclo 3** (bloqueo por permiso 403, ver §9.4). Todo lo de abajo está preparado para que la publicación sea inmediata en cuanto la usuaria instale la app de GitHub en el repo con escritura.

### 11.1 Rama y PR
- Rama: `rostercal-v3` (desde `main`).
- PR contra `main`. Título sugerido: `RosterCal v3.27: código antes del rango, rango mes-primero, año de 4 cifras en rangos y Dep/Arr delante del número (elimina Supabase y el panel de admin)`.
- Descripción del PR: el archivo `PR_DESCRIPTION.md` en esta misma carpeta (copia de este informe, resumida para GitHub).
- **No hay push directo a `main`.** La usuaria ya autorizó publicar sin pedir permiso, pero el PR sigue siendo la vía: se fusiona desde GitHub cuando ella lo vea.

### 11.2 Archivos que entran en el PR (carpeta `~/workspace/rostercal-mejorado/`)
| Archivo | Acción |
|---|---|
| `index.html`, `ui.js`, `app.js`, `airports.js`, `event_codes.js`, `styles.css` | Sustituir (reescritura v3.2) |
| `manifest.json`, `sw.js`, `icon.svg`, `icon-180.png`, `icon-192.png`, `icon-512.png` | Sustituir (PWA offline, iconos nuevos) |
| `bookmarklet.js` | Nuevo (antes vivía dentro de `app.js` en la v2) |
| `README.md` | Sustituir (documentación v3.2) |
| `INFORME.md` | Nuevo (auditoría completa) |
| `PR_DESCRIPTION.md` | Nuevo (descripción del PR) |
| `.gitignore` | Nuevo (excluye `test-output.ics`) |
| `test-roster-dic2026.txt`, `test-rostercal.mjs`, `test-rostercal-edge.mjs`, `test-rostercal-ciclo2.mjs`, `test-rostercal-ciclo3.mjs`, `test-rostercal-ciclo4.mjs`, `test-rostercal-ciclo4-ui.mjs`, `test-rostercal-ciclo5.mjs`, `test-rostercal-ciclo5-ui.mjs`, `test-rostercal-ciclo6.mjs`, `test-rostercal-ciclo6-ui.mjs`, `test-rostercal-ciclo7.mjs`, `test-rostercal-ciclo7-ui.mjs`, `test-rostercal-ciclo8.mjs`, `test-rostercal-ciclo8-ui.mjs`, `test-rostercal-ciclo9.mjs`, `test-rostercal-ciclo9-ui.mjs`, `test-rostercal-ciclo10.mjs`, `test-rostercal-ciclo10-ui.mjs`, `test-rostercal-ciclo11.mjs`, `test-rostercal-ciclo11-ui.mjs`, `test-rostercal-ciclo12.mjs`, `test-rostercal-ciclo12-ui.mjs`, `test-rostercal-ciclo13.mjs`, `test-rostercal-ciclo13-ui.mjs`, `test-rostercal-ciclo14.mjs`, `test-rostercal-ciclo14-ui.mjs`, `test-rostercal-ciclo15.mjs`, `test-rostercal-ciclo15-ui.mjs`, `test-rostercal-ciclo16.mjs`, `test-rostercal-ciclo16-ui.mjs`, `test-rostercal-ciclo17.mjs`, `test-rostercal-ciclo17-ui.mjs`, `test-rostercal-ciclo18.mjs`, `test-rostercal-ciclo18-ui.mjs`, `test-rostercal-ciclo19.mjs`, `test-rostercal-ciclo19-ui.mjs`, `test-rostercal-ciclo20.mjs`, `test-rostercal-ciclo20-ui.mjs`, `test-rostercal-ciclo21.mjs`, `test-rostercal-ciclo21-ui.mjs`, `test-rostercal-ciclo22.mjs`, `test-rostercal-ciclo22-ui.mjs`, `test-rostercal-ciclo23.mjs`, `test-rostercal-ciclo23-ui.mjs`, `test-rostercal-ciclo24.mjs`, `test-rostercal-ciclo24-ui.mjs`, `test-rostercal-ciclo25.mjs`, `test-rostercal-ciclo25-ui.mjs`, `test-rostercal-ciclo26.mjs`, `test-rostercal-ciclo26-ui.mjs`, `test-rostercal-ciclo27.mjs`, `test-rostercal-ciclo27-ui.mjs`, `test-rostercal-ciclo28.mjs`, `test-rostercal-ciclo28-ui.mjs` | Nuevos (pruebas: 2351 comprobaciones) |
| `roster-ejemplo-dic2026.ics` | Nuevo (.ics de ejemplo regenerado con la v3.27) |
| `test-output.ics` | **NO se publica** (lo generan las pruebas; está en `.gitignore`) |

### 11.3 Archivos que hay que BORRAR del repo (la parte crítica de privacidad)
| Archivo (repo actual) | Por qué se borra |
|---|---|
| `dashboard.html` | **Panel de admin que expone los rosters de todas las usuarias** (búsqueda por Staff No., por mes, borrado masivo). Es el agujero de privacidad principal. |
| `calendar.png`, `rostercalapp.png`, `rosty.png`, `rostyicon.png`, `success.gif` | Imágenes antiguas (815 KB, 531 KB, GIF de 1,1 MB). Sustituidas por los iconos nuevos de 3–12 KB. |
| (código Supabase dentro de `app.js` e `index.html`) | Se elimina al sustituir esos archivos: claves, `SupabaseLogger` y la contraseña del admin escrita en el código. |

**OJO al publicar:** un push por snapshot NO admite borrados. Hay que borrar `dashboard.html` y las imágenes con las herramientas de escritura de GitHub (o desde la web), no solo subir los archivos nuevos. Si solo se suben los nuevos, el panel antiguo seguiría publicado en GitHub Pages.

### 11.4 Después de fusionar
1. GitHub Pages (https://adriacp96.github.io/rostercal/) servirá la v3.27 automáticamente.
2. La usuaria **debe revocar la clave de Supabase** del proyecto antiguo: la v2 publicada sigue subiendo rosters hasta que se actualice el despliegue.
3. Probar en iPhone real: botón "Probar con diciembre 2026" → "Importar al calendario" → comprobar EK215 (30 nov) y EK186 (14–15 dic); después, primer pegado real de un mes completo.

## 12. Ciclo 4 (misma noche) — v3.3: más formatos de pegado, control por evento y modo claro

La v3.2 tampoco se dio por terminada. Se probó el parser con una sonda de 20 formatos de pegado plausibles de la vista Print / Trip, y se cazaron **7 fallos reales** (todos reproducidos antes de arreglarlos), además de 3 mejoras de interfaz.

### 12.1 Crítico — Tres formatos de fecha rechazaban el roster entero
- `"13.12.2026"`, `"Dec 13, 2026"` y `"2026/12/13"` devolvían 0 eventos: el parser no reconocía la fecha y rechazaba todo el texto sin decir qué formato fallaba.
- **Arreglo:** separador `.` en fechas numéricas, `/` en el formato ISO y mes primero (`Dec 13, 2026`, `December 13 2026`). Con cuidado: `"December 2026"` sin día no crea un día 20 fantasma con el "20" de 2026 (el día lleva `(?!\d)`).

### 12.2 Crítico — El año se comía una hora
- `"31-Dec 12:50 187 DXB..."` (fecha sin año seguida de la hora de report): el regex tomaba el "12" de las 12:50 como año 12 y el marcador quedaba seguido de ":", así que la fecha se descartaba y el vuelo desaparecía.
- **Arreglo:** el año, si viene, no puede ir seguido de `:` (además de no ir seguido de dígito). Ahora el 31 dic sin año hereda 2026 y el 01 ene siguiente sube a 2027 con su layover entre medias.

### 12.3 Grave — Un vuelo fantasma por la palabra DURATION
- `"Report 06:45 EK185 DXB 08:15 BCN 12:50 Duration 07:35 Duty End 13:20"` creaba, además del EK185 real, un "EK15 BCN → DUR" (Durban existe como aeropuerto): el "15" era de las 08:15 y el "DUR" de DURATION.
- **Arreglo:** en la detección de vuelos incompletos, el destino debe ser una palabra completa (no seguido de letra) y el número no puede ir precedido de dígito ni de ":". El EK185 queda solo, sin fantasma.

### 12.4 Grave — Vuelo sin "EK" a aeropuerto desconocido: silencio total
- `"123 DXB 09:00 SVO 13:30"` desaparecía sin avisar y el día quedaba listado como "sin asignación". (SVO no es destino de Emirates; Moscú es DME, que sí está en la tabla.)
- **Arreglo:** solo se salta en silencio si NO hay "EK" y NINGÚN aeropuerto se conoce. Si uno se conoce y el otro no, el tramo avisa como aeropuerto desconocido. Y un día con avisos de vuelo ya no se lista como "sin asignación".

### 12.5 Medio — El encabezado de rango creaba días falsos
- `"01-Dec-26 to 31-Dec-26"` pegado con el resto creaba el 01 y el 31 dic como "sin asignación" en pegados parciales (en un mes completo se fusionaban con las filas reales, pero en un parcial mentían).
- **Arreglo:** los marcadores dentro de un encabezado de rango `FECHA to FECHA` se excluyen antes de partir en días.

### 12.6 Medio — Ruta con guion y la palabra "Standby"
- `"EK185 DXB-BCN 08:15-12:50"` (resumen de la página Trip) no se leía y quedaba como código desconocido. `"Standby 0600-1800"` tampoco se reconocía como standby.
- **Arreglo:** ruta con guion aceptada (con y sin llegada; sin llegada queda no interpretada) y código `STANDBY` añadido (02:00Z–14:00Z para 0600-1800).

### 12.7 Aeropuertos nuevos y una regla de husos que hay que conocer
- 10 destinos de Emirates que faltaban: CTU, TFU, SZX, RGN, SCL, YVR, HGH, XIY, KMG, SKG. Total: **183 aeropuertos**.
- **Vancouver (YVR):** la base IANA vigente dice que Columbia Británica queda en horario de verano permanente (-7) desde 2027, mientras Los Ángeles sigue a -8 en invierno; en 2026 Vancouver aún era -8. Verificado contra `zoneinfo` de Python e `Intl` de Node, que coinciden. La app usa la base del propio iPhone, así que sigue la regla vigente sin offsets fijos: por eso se prueban los dos años (YVR ene 2026 → 21:30Z; ene 2027 → 20:30Z; LAX ene 2027 → 21:30Z). Mi primera expectativa del test estaba mal; la app tenía razón.

### 12.8 Interfaz: incluir/excluir por evento, copiar .ics y modo claro
- **Casillas "Incluir" en la vista previa:** cada evento se puede quitar del calendario sin editar el texto; al marcar/desmarcar se regenera el .ics y el resumen ("11 de 12 eventos incluidos"). Si se desmarca todo, "Importar" se desactiva.
- **Botón "Copiar .ics":** copia el archivo generado al portapapeles.
- **Modo claro:** la app era solo oscura; ahora sigue `prefers-color-scheme` del iPhone (fondo claro, texto oscuro, mismo contraste).
- **Resto real cazado al probar la interfaz:** con el cuadro vacío, el textarea seguía mostrando el .ics viejo aunque el botón estaba desactivado. Ahora se vacía y se oculta la tarjeta de resultado. (El check de mi propia prueba que lo cubría era tramposo —siempre pasaba— y se reescribió para ser exigente.)

### 12.9 Pruebas nuevas del ciclo 4 (80 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo4.mjs     # 58 PASS — fechas nuevas, año/hora, fantasma EK15,
                                   #   SVO, encabezado, ruta con guion, STANDBY,
                                   #   10 aeropuertos nuevos, YVR 2026/2027, UI estática
node test-rostercal-ciclo4-ui.mjs  # 22 PASS — interfaz con DOM simulado: ejemplo,
                                   #   layovers sí/no, desmarcar EK185 y volver a
                                   #   marcarlo, copiar .ics, desmarcar todo, vacío
```
- Total acumulado: **215 comprobaciones (40 + 17 + 32 + 46 + 58 + 22), 0 fallos.** Las 6 suites en verde tras los cambios.
- El ciclo 4 también cazó 3 errores en mis propias expectativas de test (RGN es +6:30, no +8:30; SKG en enero es +2; YVR 2027 es -7, no -8): se corrigieron las expectativas, no el código, y se dejaron documentadas en los tests.
- Verificado además: sintaxis de los 4 JS (`node --check`), `.ics` de ejemplo regenerado con la v3.3 (PRODID v3.3, 24 eventos), app completa ~100 KB y **ningún archivo de código contiene "supabase" ni URLs externas**.

### 12.10 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 4** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.3**, pruebas **215**, aeropuertos **183**, y se añaden `test-rostercal-ciclo4.mjs` y `test-rostercal-ciclo4-ui.mjs` a los archivos del PR.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 13. Ciclo 5 (misma noche) — v3.4: report detrás del vuelo, meses en español y botón Limpiar

La v3.3 tampoco se dio por terminada. Se probó el parser con formatos de la página Trip y con pegados en español, y se cazaron **5 fallos reales** (todos reproducidos antes de arreglarlos), además de 14 aeropuertos que faltaban.

### 13.1 Crítico — El report de la página Trip se perdía
- `"EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20"` (formato de la página Trip, donde el Report viene DESPUÉS del vuelo): el evento empezaba a la salida (04:15Z) en vez de al report (02:45Z), y el eGate tampoco aparecía en la descripción. Lo mismo en una pata suelta: `"EK567 BLR 20:20 DXB 23:00 Report 19:30"` empezaba a las 14:50Z en vez de a las 14:00Z.
- **Arreglo:** si no hay report antes del vuelo, se busca el etiquetado (`Report` / `Rep`) en el segmento posterior, y lo mismo para el eGate. Es seguro en un turnaround: la ventana de 30 min–4 h antes de la salida rechaza el report del tramo siguiente. Probado: con `"566 DXB 13:35 … Duty End 18:05 Report 19:30 567 …"`, el EK566 NO coge el 19:30 (empieza a la salida, 09:35Z) y el EK567 sí (14:00Z).

### 13.2 Grave — "EK0185" no era el EK185
- Un número de vuelo con cero a la izquierda quedaba como `"EK0185"` en el resumen, el UID y la vista previa, sin coincidir con el resto de la app; y el mismo vuelo pegado como "185" y como "0185" se duplicaba.
- **Arreglo:** el número se normaliza (`EK0185` → `EK185`, `EK001` → `EK1`). El mismo vuelo con y sin cero ya no se duplica (probado). Los tests antiguos que buscaban `"EK001"` se actualizaron a `"EK1"` (la normalización es el comportamiento correcto, no un apaño del test).

### 13.3 Meses en español
- `"13-dic-26"`, `"13-ene-27"`, `"13-abr-27"`, `"13-ago-27"` y `"13 de diciembre de 2026"` no se reconocían: el roster entero se rechazaba. La app es en español y el roster puede pegarse desde un texto en español.
- **Arreglo:** abreviaturas y nombres completos en español (ENE, ABR, AGO, DIC, enero…diciembre) y separador `"de"` aceptado (`"13 de diciembre de 2026"`). Los espacios duros (non-breaking space) ya se normalizaban y se añadió la prueba.

### 13.4 Medio — "Limpiar" dejaba el .ics viejo listo para importar
- El botón Limpiar solo vaciaba el cuadro de texto: el .ics anterior seguía en el textarea y el botón "Importar al calendario" seguía activado, listo para importar un mes que la usuaria acababa de borrar de la pantalla.
- **Arreglo:** `resetResult()` compartido por Limpiar, cuadro vacío y error de parseo: descarta el .ics, oculta la tarjeta de resultado y desactiva Importar. Probado con DOM simulado (cargar ejemplo → Limpiar → nada queda → cargar otra vez funciona igual).

### 13.5 Aeropuertos: 14 destinos nuevos (197 en total)
- China: NKG (Nankín), CGO (Zhengzhou), WUH (Wuhan), YNT (Yantai), SHE (Shenyang), TAO (Qingdao), FOC (Fuzhou), XMN (Xiamen) — todos Asia/Shanghai (+8). MUX (Multán, +5), CGP (Chattogram, +6), KGL (Kigali, +2), COO (Cotonú, +1), TIF (Taif, +3), SVO (Moscú Sheremétievo, +3, por códigos compartidos y desvíos).
- El caso de "aeropuerto desconocido" de las pruebas pasa de SVO a SSH (Sharm el-Sheij), que sigue sin estar en la tabla.

### 13.6 Pruebas nuevas del ciclo 5 (67 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo5.mjs     # 37 PASS — report detrás, eGate detrás, "+1",
                                   #   EK0185, cabecera Print, meses en español,
                                   #   pata Trip suelta, horas con punto,
                                   #   medianoche, 14 aeropuertos, anti-duplicado
node test-rostercal-ciclo5-ui.mjs  # 30 PASS — Limpiar descarta el .ics, versión
                                   #   v3.4, sin supabase ni URLs externas
```
- Total acumulado: **282 comprobaciones (40 + 17 + 32 + 46 + 58 + 22 + 37 + 30), 0 fallos.** Las 8 suites en verde tras los cambios.
- Rendimiento: parsear el mes completo de diciembre 2026 tarda **~6 ms** (200 repeticiones).
- Verificado además: sintaxis de los JS (`node --check`), `.ics` de ejemplo regenerado con la v3.4 (PRODID v3.4, 24 eventos, CRLF, máx. 75 octetos por línea), app completa ~100 KB (284 KB con pruebas) y **ningún archivo de código contiene "supabase" ni URLs externas**.
- Las suites antiguas que fijaban la versión (v3.3) y el caso SVO se actualizaron a v3.4 y a SSH: eran pins de la versión anterior, no regresiones.

### 13.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 5** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.4**, pruebas **282**, aeropuertos **197**, y se añaden `test-rostercal-ciclo5.mjs` y `test-rostercal-ciclo5-ui.mjs` a los archivos del PR.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.


## 14. Ciclo 6 (misma noche) — v3.5: fin de servicio con hora extra, mes por defecto, escalas largas y avisos visibles

La v3.4 tampoco se dio por terminada. Se probaron formatos y casos que la v3.4 no había visto, y se cazaron **6 fallos reales** (todos reproducidos con una sonda antes de arreglarlos), además de 4 aeropuertos que faltaban y de la documentación desactualizada.

### 14.1 Grave — Una hora extra detrás del vuelo se colaba como fin de servicio
- `"13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20 Bus 15:00"` (una hora de autobús pegada detrás de la fila): el evento terminaba a las **14:00Z** en vez de a las 12:20Z (fin de servicio 13:20). La heurística posicional tomaba siempre la última hora del segmento.
- **Arreglo:** el fin de servicio posicional solo se aplica si el segmento trae 2 horas como mucho (duración + fin de servicio, que es lo que trae la vista Print real). Con más horas no se adivina: el evento termina en la llegada y se genera un **aviso**. La duración real no se pierde: el fin de servicio etiquetado ("Duty End") sigue funcionando siempre.

### 14.2 Grave — Los avisos del parser no se veían en ningún sitio
- `parseRoster` ya devolvía `warnings`, pero `ui.js` no los mostraba: se generaban y se perdían. Un fin de servicio no determinado pasaba desapercibido.
- **Arreglo:** los avisos salen en la tarjeta de resultado en un cuadro ámbar (`alert warn`, con su estilo en modo claro y oscuro). Probado con DOM simulado.

### 14.3 Grave — El formato antiguo "01 Mon" se fechaba con el mes actual en silencio
- Un roster pegado como `"01 Mon XX"` (sin mes ni año) tomaba el mes en curso del teléfono. Pegar en diciembre un roster de enero creaba diciembre, sin avisar.
- **Arreglo:** `parseRoster` acepta `defaultYear`/`defaultMonth`, y la interfaz tiene un campo **Mes del roster** (con el mes actual por defecto). Solo se usa si el texto no trae mes ni año; una fecha completa del texto siempre manda. También se limpió un resto de código muerto en la lógica de cambio de año (`&& false`).

### 14.4 Medio — "Sept" de 4 letras perdía el año
- `"13-Sept-27"` se leía como **2026-09-13**: el regex solo conocía "SEP" y el año se perdía (se heredaba 2026).
- **Arreglo:** "SEPT" añadido a los meses reconocidos. Probado con año 26 y 27, y sin año.

### 14.5 Medio — Report 3 h 30 min antes de la salida se descartaba
- La ventana del report posicional era de 30 min–3 h; un report a 3 h 30 min se ignoraba y el evento empezaba en la salida. La ventana del report etiquetado ya era de 4 h.
- **Arreglo:** la ventana posicional es ahora de 30 min–4 h, igual que la etiquetada. Un report a 4 h 30 min sigue fuera de ventana (probado).

### 14.6 Medio — Standby con rango explícito mentía en el título
- `"S12 08:00-16:00"` salía como "Standby desde las 12:00" con horas de 08:00 a 16:00: el título del código trae una hora que el rango explícito desmiente.
- **Arreglo:** con rango explícito, el título del standby es genérico ("Reserva standby"); sin rango, sigue siendo "Standby desde las 12:00" de día completo.

### 14.7 Escalas largas: el tope era de 72 h
- Una escala de 5 días entre dos patas del mismo viaje no generaba evento de layover: el tope de 72 h la borraba en silencio. Una escala de más de 7 días sigue sin generarse (ya no es una escala de un mismo viaje).
- **Arreglo:** tope subido a 7 días (168 h). Probado: escala de 5 días en LHR genera layover de 121:00; de 8 días, no.

### 14.8 Aeropuertos: 4 destinos nuevos (201 en total)
- **CCJ** Calicut (Asia/Kolkata), **DAD** Da Nang (Asia/Bangkok, destino nuevo de Emirates desde junio de 2025), **SAI** Siem Reap (Asia/Phnom_Penh, también desde junio de 2025) y **DAM** Damasco (Asia/Damascus). Verificados contra la red de destinos de Emirates.
- Mi primera expectativa del test para CCJ estaba mal (15:30 local +5:30 son las 10:00Z, no las 09:00Z): se corrigió la expectativa, no el código, como ya pasó en el ciclo 4 con RGN, SKG e YVR.

### 14.9 Interfaz: el resumen por fin cuenta standby y otros duties
- El resumen decía "X eventos · A vuelos · B libres · C formación · D layovers" y no contaba los standby ni los duties generales (entrevistas, oficina): las partes no sumaban el total y un mes con standby parecía tener eventos perdidos.
- **Arreglo:** el resumen añade "· N standby" y "· N otros duties" cuando hay. Probado con DOM simulado (SBY + IV).
- Además: cabeceras de la tabla de vista previa con `scope="col"` (accesibilidad), meta `mobile-web-app-capable` (la de Apple estaba obsoleta) y estilo para el campo de mes en modo claro y oscuro.

### 14.10 Pruebas nuevas del ciclo 6 (60 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo6.mjs     # 25 PASS — fin de servicio con hora extra,
                                   #   Sept, report 3h30m, S12 con rango,
                                   #   escala 5 días, mes por defecto,
                                   #   4 aeropuertos, .ics de diciembre
node test-rostercal-ciclo6-ui.mjs  # 35 PASS — resumen con standby, avisos
                                   #   visibles, mes por defecto, versión v3.5
```
- Total acumulado: **342 comprobaciones (40 + 17 + 32 + 46 + 58 + 22 + 37 + 30 + 25 + 35), 0 fallos.** Las 10 suites en verde tras los cambios.
- Las suites antiguas que fijaban la versión (v3.4) y el número de aeropuertos (197) se actualizaron a v3.5 y a 201: eran pins de la versión anterior, no regresiones (igual que en el ciclo 5 con v3.3 y SVO).
- Rendimiento: parsear diciembre 2026 tarda **~6 ms** (200 repeticiones). App completa ~100 KB (308 KB con pruebas). Sintaxis de los 4 JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.5 (PRODID v3.5, 24 eventos, CRLF, máx. 75 octetos por línea): es idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 14.11 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 6** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.5**, pruebas **342**, aeropuertos **201**, y se añaden `test-rostercal-ciclo6.mjs` y `test-rostercal-ciclo6-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.5.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 15. Ciclo 7 (misma noche) — v3.6: avión en la línea del vuelo, CSV/pipes, RDO/GDO y "Seleccionar todos"

La v3.5 tampoco se dio por terminada. Se probó el parser con una sonda de 20 formatos/códigos plausibles que la v3.5 no había visto, y se cazaron **7 fallos reales** (todos reproducidos con la sonda antes de arreglarlos), además de 1 fallo que introdujo mi propio primer arreglo.

### 15.1 Grave — El avión entre el número y el origen borraba el vuelo
- `"13-Dec-26 06:45 EK185 B77W DXB 08:15 BCN 12:50"` (como pega la página Trip, que muestra el avión) devolvía 0 eventos y el día salía como código "EK185" no reconocido.
- **Arreglo:** token de avión opcional entre el número y el origen (B77W, B777, A380, A350-900, B777-300ER), también en la ruta con guion y en la detección de vuelos incompletos.

### 15.2 Grave — Mi propio arreglo se comía el vuelo real (cazado por la sonda, no por la usuaria)
- El primer token de avión aceptaba un número pelado de 3 cifras: `"26 185 DXB..."` (año 26 + vuelo 185) se leía como vuelo 26 con avión "185", y `"06:45 185..."` como vuelo 45. El vuelo real desaparecía y 13 pruebas antiguas fallaron de golpe.
- **Arreglo:** el token de avión exige letra (B77W, B777, A380) o guion (777-300ER). Un número pelado nunca es avión. Las 13 pruebas volvieron a verde sin tocar sus expectativas.

### 15.3 Grave — CSV, pipes y punto y coma se perdían en silencio
- `"13-Dec-26,06:45,185,DXB,08:15,BCN,12:50"` (o con `|` o `;`) devolvía 0 eventos y el día quedaba como "sin asignación", sin ningún aviso.
- **Arreglo:** en `splitDayBlocks` se normalizan `,` `;` `|` a espacio antes de parsear. `"Dec 13, 2026"` sigue funcionando igual.

### 15.4 Grave — RDO/GDO y "Día libre" en español se tragaban como "sin asignación"
- `"04-Dec-26 RDO"` (Rostered Day Off), `"GDO"` (Guaranteed Day Off) y `"04-Dec-26 Día libre"` no generaban evento y el día quedaba listado como "sin asignación": una tripulante podía creer que estaba disponible para asignación en un día libre.
- **Arreglo:** RDO, GDO, LIBRE y VACACIONES son días libres de día completo. Lo mismo para LAYOVER y REST sin horas: ahora son eventos de layover/descanso de día completo (sin poner "Dubái" como ubicación de un día que se pasa en la escala).

### 15.5 Medio — Códigos de formación y deadhead que no existían
- `"TRG 08:00-16:00"`, `"CRM 09:00-13:00"`, `"REFRESHER 08:00-12:00"` y `"DH 08:00-16:00"` quedaban como no interpretados aunque trajeran horas.
- **Arreglo:** TRG, TRAINING, CRM, REFRESHER y DH/DHD añadidos. DH sin horas ni vuelo sigue como no interpretado (nunca se inventan horas). "SEP" genérico NO se añade a propósito: también es la abreviatura de septiembre y el parser lo saltaría como mes; queda como no interpretado con las horas a la vista, que es lo seguro.

### 15.6 Medio — Report sin etiqueta detrás del vuelo
- `"13-Dec-26 185 DXB 08:15 BCN 12:50 06:45"` (columnas reordenadas por una extracción de PDF): el evento empezaba en la salida (04:15Z) y el report se perdía en silencio.
- **Arreglo:** si el segmento posterior trae una sola hora, no es el fin de servicio y cae 30 min–4 h antes de la salida, es el report. Pero la duración sola detrás ("07:35") NO se acepta como report: se comprueba que esa hora no sea exactamente la duración del vuelo.

### 15.7 Menor — Horas con segundos y ventana de códigos
- `"08:15:00"` hacía que el vuelo se perdiera en silencio. Ahora se aceptan segundos opcionales (se ignoran).
- La ventana de búsqueda de códigos pasa de 8 a 16 tokens: un prefijo largo ("ART OF SERVICE BUSINESS CLASS DAY 1 (AM) EXTRA WORDS HERE AJA1...") empujaba el código fuera y el día caía como "sin asignación".

### 15.8 Interfaz: "Seleccionar todos" / "Ninguno"
- Marcar o desmarcar las casillas una a una era un engorro con un mes entero. Ahora hay dos botones en la vista previa que marcan o desmarcan todo y regeneran el .ics. Probado con DOM simulado, incluido desmarcar uno a mano y volver a marcar todos.

### 15.9 Limitación conocida (no es un fallo): vuelo con escala intermedia en una línea
- `"EK001 DXB 08:00 LHR 12:00 JFK 15:00"` (un mismo número con parada intermedia) se importa como un solo evento DXB→LHR que termina en la última hora (15:00Z): no se pierde el día, pero la segunda pata no sale como evento propio. La vista Print y la página Trip listan las patas por separado, que es el formato que la app espera; no se ha inventado una segunda pata.

### 15.10 Pruebas nuevas del ciclo 7 (71 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo7.mjs     # 37 PASS — avión, CSV/pipes, segundos,
                                   #   RDO/GDO/LIBRE, TRG/CRM/DH, report
                                   #   detrás, ventana de códigos, diciembre
node test-rostercal-ciclo7-ui.mjs  # 34 PASS — Seleccionar todos / Ninguno,
                                   #   versión v3.6
```
- Total acumulado: **413 comprobaciones (342 + 71), 0 fallos.** Las 12 suites en verde tras los cambios.
- El fallo introducido por mi propio arreglo (15.2) se cazó corriendo las suites antiguas ANTES de dar el ciclo por terminado: 13 fallos que volvieron a verde solo corrigiendo el regex, sin tocar ninguna expectativa antigua. La única expectativa corregida en este ciclo fue una mía en la prueba nueva de interfaz (el ejemplo de la UI genera 12 eventos, no 24; los 24 son del archivo de diciembre completo).
- Rendimiento: parsear diciembre 2026 tarda **~6 ms** (200 repeticiones). App completa ~100 KB (352 KB con pruebas). Sintaxis de los 5 JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.6 (PRODID v3.6, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 15.11 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 7** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.6**, pruebas **413**, aeropuertos **201**, y se añaden `test-rostercal-ciclo7.mjs` y `test-rostercal-ciclo7-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.6.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 16. Ciclo 8 (misma noche) — v3.7: horas sin dos puntos, escala en una línea y cancelar Compartir no descarga

La v3.6 tampoco se dio por terminada. Se probó el parser con una sonda de formatos que la v3.6 no había visto, y se cazaron **6 fallos reales** (todos reproducidos con la sonda antes de arreglarlos), además de 1 fallo de interfaz.

### 16.1 Grave — Report / fin de servicio / eGate sin dos puntos se perdían en silencio
- `"EK185 DXB 08:15 BCN 12:50 Report 0645 Duty End 1320 E-Gate 0615"` (como pega a veces una extracción de PDF): el evento empezaba en la salida (04:15Z) en vez de en el report (02:45Z), terminaba en la llegada (11:50Z) en vez de en el fin de servicio (12:20Z) y el eGate no aparecía en la descripción. Lo mismo con la columna Rep del Print (`"13-Dec-26 0645 185 DXB..."`) y con el report etiquetado detrás del vuelo en un turnaround (`"Report 1930"` del EK567, que empezaba a las 14:50Z en vez de a las 14:00Z).
- **Arreglo:** los regex de report, fin de servicio y eGate (etiquetados, posicionales y el report detrás del vuelo) aceptan ahora `0645` además de `06:45`/`06.45`/`06:45:00`. Las ventanas de validez (30 min–4 h antes de la salida, llegada a +3 h) siguen protegiendo: un `2026` suelto en el texto se lee como 20:26 pero cae fuera de ventana y se rechaza.

### 16.2 Grave — Vuelo con escala intermedia en una línea: la llegada de JFK era el fin de servicio
- `"EK001 DXB 08:00 LHR 12:00 JFK 15:00"` (un mismo número con parada intermedia, como resume la página Trip): el evento DXB→LHR terminaba a las **15:00Z** en vez de a las 12:00Z, porque la hora de llegada a JFK se tomaba como fin de servicio posicional. Y la segunda pata desaparecía sin avisar.
- **Arreglo:** si lo que viene detrás del vuelo es un aeropuerto + hora, no es el fin de servicio: es la segunda pata. Sin hora de salida, queda como no interpretada con el motivo (`"falta la hora de salida (llegada 15:00 JFK)"`) y la primera pata termina en su llegada. Con salida (`"... LHR 12:00 13:00 JFK 15:00"`, escala de 1 h), la segunda pata se crea como vuelo propio (LHR→JFK 13:00Z→20:00Z). Con escala de más de 12 h (`"... 01:00 JFK 15:00"`), no se importa como parte del mismo vuelo: queda no interpretada con el motivo y la primera pata termina en su llegada.
- **Discriminador:** `"07:35 BCN 13:20"` detrás del vuelo NO es una segunda pata: es duración + destino + fin de servicio. Si la primera hora es exactamente la duración del vuelo, el fin de servicio sí se aplica (12:20Z) y no sale ningún aviso.

### 16.3 Medio — Cancelar la hoja Compartir descargaba un archivo no pedido
- En `ui.js`, `importICS()` caía a `downloadICS()` ante CUALQUIER error de `navigator.share()`, incluido que la usuaria cancelara: el teléfono descargaba un .ics que nadie había pedido.
- **Arreglo:** si el error es `AbortError` (la usuaria canceló), se avisa "Importación cancelada" y no se descarga nada. Solo un fallo real de compartir (p. ej. `NotAllowedError`) o no tener Compartir cae a descarga. Probado con Compartir simulado en los 4 casos (cancelar, éxito, fallo, sin Compartir).

### 16.4 Otros casos de la sonda (ya funcionaban, ahora con prueba)
- Fila partida por los saltos de línea de una copia de PDF, marcador `+1` en la llegada, standby nocturno `22:00-06:00` que cruza la medianoche y turnaround sin `EK` en el segundo tramo: todos correctos, con sus pruebas.

### 16.5 Pruebas nuevas del ciclo 8 (58 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo8.mjs     # 30 PASS — horas sin dos puntos,
                                   #   escala en una línea (formas A y B,
                                   #   escala >12 h), duración+destino+fin
                                   #   de servicio, fila partida, +1, SBY
                                   #   nocturno, diciembre 2026
node test-rostercal-ciclo8-ui.mjs  # 28 PASS — cancelar Compartir no
                                   #   descarga, fallo de compartir sí cae
                                   #   a descarga, versión v3.7
```
- Total acumulado: **471 comprobaciones (413 + 58), 0 fallos.** Las 14 suites en verde tras los cambios.
- Al subir la versión a v3.7, 15 comprobaciones antiguas que fijaban v3.6 (pie, caché del service worker, PRODID) fallaron: eran pins de la versión anterior, no regresiones, y se actualizaron a v3.7 como ya se hizo en los ciclos 5 y 6 con v3.4 y v3.5. La única comprobación corregida por un fallo del harness fue una mía en la prueba nueva de interfaz (`document.body` no existía en el DOM simulado; en el navegador real sí).
- Rendimiento: parsear diciembre 2026 tarda **~6 ms** (200 repeticiones). App completa ~100 KB (380 KB con pruebas). Sintaxis de los 6 JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.7 (PRODID v3.7, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 16.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 8** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.7**, pruebas **471**, aeropuertos **201**, y se añaden `test-rostercal-ciclo8.mjs` y `test-rostercal-ciclo8-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.7.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 17. Ciclo 9 (misma noche) — v3.8: guiones largos de PDF, rangos con código, códigos partidos y fechas imposibles

La v3.7 tampoco se dio por terminada. Se probó el parser con una sonda de **24 formatos** que la v3.7 no había visto, y se cazaron **9 fallos reales** (todos reproducidos con la sonda antes de arreglarlos), más 1 fallo nuevo que apareció al probar el arreglo de los rangos. La sonda era un archivo temporal (`probe-ciclo9.mjs`) y se borró al terminar el ciclo; sus casos quedaron como pruebas fijas.

### 17.1 Crítico — Fecha con guion largo de PDF rechazaba el roster entero
- `"13–Dec–26 06:45 185 DXB 08:15 BCN 12:50"` (guiones largos, como los pone un PDF al copiar): `findDateMarkers` no encontraba ninguna fecha y `parseRoster` devolvía `"No se encontró ninguna fecha en el texto"`. El roster entero se perdía.
- **Arreglo:** en el paso de limpieza, todos los guiones Unicode (U+2010–U+2015, U+2212) se normalizan a `"-"` y las flechas `→`/`⇒` a `"-"`. El mismo arreglo cubre la ruta con guion largo (`"DXB–BCN 08:15–12:50"`) y la ruta con flecha (`"DXB 08:15 → BCN 12:50"`), que antes perdían el vuelo sin avisar: el regex de vuelo acepta ahora también un guion opcional antes del destino.

### 17.2 Grave — Avión entre paréntesis y "A350-1000" se leía como vuelo EK1000
- `"EK185 (B77W) DXB 08:15 BCN 12:50"`: el vuelo se perdía porque el regex de avión no aceptaba paréntesis.
- `"EK185 A350-1000 DXB 08:15 BCN 12:50"`: el `1000` de `A350-1000` se leía como un segundo vuelo (EK1000) con la misma ruta.
- **Arreglo:** el token de avión acepta paréntesis opcionales y 3–4 dígitos tras el guion; y se añadió una guarda de carácter previo (dígito, `:` o `-`) en la recogida de coincidencias de vuelo, en la ruta con guion y en la búsqueda de vuelos incompletos, para que un número que forma parte de un token mayor (como `A350-1000`) no se tome como vuelo. La trampa del ciclo 3 (`"13 Dec 26 185"` = año 26 + vuelo 185) sigue pasando: el `185` va precedido por un espacio.

### 17.3 Medio — Fechas sin separadores, códigos standby partidos y códigos desconocidos
- **Fechas sin separadores:** `"13DEC26"` y `"13DEC"` se rechazaban como fecha desconocida. Nuevo patrón D en `findDateMarkers` (`13DEC26` / `13DEC`, con año heredado si falta). Con él, diciembre 2026 sigue exacto.
- **Códigos standby partidos:** `"SQA 0030"`, `"S 17"`, `"SO 21"` y `"SL 21"` (con espacio entre código y número) quedaban como "sin asignación" en silencio. `findCode` ahora recompone el código partido con el número siguiente (`SQA0030`, `S17`, `SO21`, `SL21`). `SL21` no trae hora de inicio en el propio código (a diferencia de S17/SO21/SQA0030): queda como no interpretado con el motivo, sin inventar horas.
- **Códigos de solo letras desconocidos:** `"MAT"`, `"LO"`, `"SB 08:00-16:00"` quedaban como "sin asignación" en silencio: el día se podía confundir con un día sin asignar. `unknownCodeToken` ahora los marca como no interpretados, con una lista de palabras de cabecera que no son códigos (AM, PM, TO, AT, IN, ON, BY, OF, FOR, AND, THE, NO, DAY, DATE, TYPE, REP, TIME, DUR, DUTY, END, GATE, EGATE, BUS, TIMINGS, CREW, TRIP, FROM, UNTIL, NEXT, VIEW, OPEN, CLOSE, ART, CLASS, FIRST). **Limitación conocida (documentada, no un fallo):** `"MED"` se deja como sin asignación porque MED es también el aeropuerto de Medina (destino de Emirates) y es ambiguo con un código médico.

### 17.4 Grave — Fechas imposibles se rodaban al mes siguiente
- `"31-Apr-26 XX"` creaba un evento el **1 de mayo** (Date.UTC rueda el día 31 de abril al 1 de mayo) y `"29-Feb-27 XX"` creaba un evento el **1 de marzo de 2027**. Un evento en un día equivocado, sin aviso.
- **Arreglo:** nueva validación `daysInMonth` (con bisiesto): si la fecha no existe, el bloque queda como no interpretado con el motivo (`"Fecha 31-APR-2026 no existe en el calendario (ese mes tiene 30 días)"`). `"29-Feb-28"` (2028 sí es bisiesto) y `"30-Apr-26"` siguen creando su evento el día correcto.

### 17.5 Grave — Rangos con código desaparecían enteros
- `"06-Dec-26 to 11-Dec-26 LV"` (como resume la vista Print las vacaciones largas): el rango entero desaparecía — ni un solo día de LV.
- **Arreglo:** los rangos con código conocido detrás se expanden a un bloque sintético por día (2–62 días, cruza de diciembre a enero), el texto del rango se borra de la fuente para que no se cuele en el día anterior, y una fila real de un día manda sobre el rango (08 dic XX gana a 06–11 dic LV). Un rango sin código sigue quitándose como encabezado del mes.
- **Fallo nuevo que apareció al arreglarlo (cazado por la prueba, no por la usuaria):** un rango de más de 62 días con código (`"01-Jan-26 to 31-Mar-26 LV"`) no se expandía, pero el bucle del encabezado borraba sus dos marcadores y el texto entero se rechazaba como si no trajera fechas. Ahora el bucle del encabezado salta los rangos con código (código compartido en `firstCodeInTail`): el 31 de marzo queda LV y el 1 de enero queda sin asignar.

### 17.6 Pruebas nuevas del ciclo 9 (65 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo9.mjs     # 34 PASS — guion largo en fecha y ruta,
                                   #   flecha, avión entre paréntesis,
                                   #   A350-1000, 13DEC26, SQA 0030 / S 17 /
                                   #   SO 21 / SL 21, MAT / LO / SB, MED,
                                   #   31-Apr / 29-Feb-27 / 29-Feb-28,
                                   #   rangos LV / SBY / año / +62 días,
                                   #   diciembre 2026, .ics v3.8
node test-rostercal-ciclo9-ui.mjs  # 31 PASS — pegar con guiones largos
                                   #   (3 eventos), pegar rango LV (6),
                                   #   fecha imposible (0 eventos, aviso),
                                   #   archivos del service worker, IDs,
                                   #   manifest, versión v3.8
```
- Total acumulado: **536 comprobaciones (471 + 65), 0 fallos.** Las 16 suites en verde tras los cambios.
- Al subir la versión a v3.8, las comprobaciones antiguas que fijaban v3.7 (pie, caché del service worker, PRODID) se actualizaron a v3.8 como en los ciclos anteriores; eran pins de versión, no regresiones.
- Rendimiento: parsear diciembre 2026 tarda **~9,5 ms** (200 repeticiones; antes ~6 ms: el extra es la normalización y la expansión de rangos, despreciable en un teléfono). App completa ~168 KB (416 KB con pruebas). Sintaxis de los 6 JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.8 (PRODID v3.8, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 17.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 9** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.8**, pruebas **536**, aeropuertos **201**, y se añaden `test-rostercal-ciclo9.mjs` y `test-rostercal-ciclo9-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.8.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 18. Ciclo 10 (misma noche) — v3.9: ordinales, rangos con guion, RPT y la red de seguridad

La v3.8 tampoco se dio por terminada. Se probó el parser con una sonda de **29 formatos** que la v3.8 no había visto, y se cazaron **18 fallos** (11 pasaban, 18 no). De ellos, 2 eran graves y silenciosos: un vuelo que caía en el día equivocado y 5 días de vacaciones que desaparecían. La sonda era un archivo temporal (`probe-ciclo10.mjs`) y se borró al terminar el ciclo; sus casos quedaron como pruebas fijas. Los 5 casos restantes de la sonda no son fallos: son formatos que la app deja deliberadamente sin interpretar (ver §18.5).

### 18.1 Crítico — Fecha con ordinal creaba el vuelo el día equivocado
- `"13th Dec 26 06:45 185 DXB 08:15 BCN 12:50"` creaba el EK185 el **26 de diciembre** en vez del 13: el patrón mes-primero leía `"Dec 26"` como fecha (26 de diciembre) y ganaba al patrón día-primero.
- **Arreglo:** el patrón día-primero acepta el ordinal opcional (`st`, `nd`, `rd`, `th`) tras el día. Al casar `"13th Dec 26"` entero, el marcador mes-primero `"Dec 26"` queda solapado y se descarta, como ya hacía el filtro de solapes. `"1st"`, `"2nd"` y `"3rd"` también se leen. Diciembre 2026 sigue exacto y la trampa del ciclo 3 (`"13 Dec 26 185"` = año 26 + vuelo 185) sigue pasando.

### 18.2 Grave — Rangos con guion y rangos cortos perdían días en silencio
- `"06-Dec-26 - 11-Dec-26 LV"` solo importaba el **11 de diciembre**: los otros 5 días de vacaciones se perdían sin ningún aviso. Lo mismo con `"06 to 11 Dec 26 LV"` (solo el 11) y `"04-Dec-26 - 05-Dec-26 XX"` (solo el 5).
- **Arreglo:** el separador del rango acepta `"to"` o un guion (`"06-Dec-26 - 11-Dec-26 LV"`, también con guion largo de PDF), y se añadió el rango corto (`"06 to 11 Dec 26 LV"`: días 6–11 del mismo mes; si el día final es menor que el inicial, el rango empieza el mes anterior, p. ej. `"28 to 02 Jan 27"`). Ambos se expanden día a día (2–62 días) como los rangos del ciclo 9, y la cabecera con guion (`"01-Dec-26 - 31-Dec-26"`) sigue sin crear días falsos.
- **Fallo que apareció al arreglarlo (cazado por la prueba, no por la usuaria):** los separadores de fecha de los rangos se escribieron con una sola barra (`\s`, `\.`) dentro de un literal de plantilla, y JavaScript la tragaba (`\s` → `s`, `\.` → `.`): `"06. Dec 26 - 11. Dec 26 LV"` solo importaba el 11. Corregido a doble barra (`\\s`, `\\.`) como en el resto del archivo; ahora el rango con fechas con punto importa los 6 días. Lección: en los literales de plantilla, **toda** barra de un regex va doble, y el caso hay que probarlo con la fecha con punto, no solo con guion.

### 18.3 Medio — Fechas con punto, avión sin prefijo, EK con guion y RPT
- **Fechas con punto:** `"Dec. 13, 2026"` rechazaba el roster entero; `"13. Dec 26"` caía el 26 de diciembre. El separador de fecha acepta ahora punto con o sin espacio detrás (`"13. Dec 26"`, `"13 Dec. 26"`, `"13. Dec. 26"`, `"Dec. 13, 2026"`), también dentro de los rangos (`"06. Dec 26 - 11. Dec 26 LV"`).
- **Avión sin prefijo:** `"EK185 77W DXB..."` y `"EK185 (77W) DXB..."` perdían el vuelo (el token de avión exigía `B` o `A` delante). El token acepta ahora `77W` pelado (2–3 dígitos + letra), con o sin paréntesis; `A359` también.
- **Número de vuelo:** `"EK-185"` perdía el vuelo (el prefijo no aceptaba guion) y `"EK185A"` también (el número no aceptaba sufijo de letra). Ahora `EK` admite guion o espacio detrás, el número acepta sufijo (`EK185A` se conserva como tal, no se confunde con EK185) y `EK0185` se normaliza a `EK185`. La normalización con sufijo se aplicó también en la ruta con guion, en los vuelos múltiples del mismo día y en la búsqueda de vuelos incompletos.
- **RPT:** `"... BCN 12:50 RPT 0645 Duty End 1320"` perdía el report: el evento empezaba a la salida (04:15Z) en vez de al report (02:45Z). El alias `RPT` (abreviatura de report distinta de `REP`/`REPORT`) se añadió a las dos búsquedas de report etiquetado; la causa era que la búsqueda de report detrás del vuelo se saltaba cuando ya había un fin de servicio. `"RPT 06:45"` también se lee. (Detalle: `RPT` no es `REP` + `T` — es otra abreviatura; el primer intento, `REP(?:ORT|T)?`, no casaba con `RPT` y se corrigió a `(?:REP(?:ORT)?|RPT)`.)
- **Ruta con espacios:** `"EK185 DXB - BCN 08:15 - 12:50"` perdía el vuelo (el guion entre las horas no admitía espacios). La ruta con guion admite ahora espacios a ambos lados de los dos guiones.

### 18.4 Grave — La red de seguridad: lo que parece un vuelo ya no desaparece en silencio
- `"13-Dec-26 185 DXB 08:15 Barcelona 12:50"` (destino con el nombre de la ciudad en vez del código IATA) dejaba el día como **"sin asignación"** en silencio: ni evento, ni aviso. Lo mismo pasaba con `"185 DXB 0815h BCN 1250h"` y con `"185 DXB 8:15 AM BCN 12:50 PM"`.
- **Arreglo:** en el paso 3 de `parseRoster`, si un bloque sin código ni vuelo contiene un aeropuerto conocido **y** dos horas (con dos puntos, o peladas de 4 cifras como `"0815"`), queda como **no interpretado** con el motivo (`"parece un vuelo (aeropuerto DXB y horas en el texto) pero no se pudo leer la ruta..."`), en vez de caer en "sin asignación". El año del roster (`"2026"`) no se cuenta como hora: si no, cualquier día con el año escrito entero y una sola hora más se marcaría como vuelo. La usuaria lo ve en la interfaz como "Sin interpretar (1) — no se importan", con el botón Importar desactivado, y lo revisa en el roster oficial.
- La interfaz ya menciona los formatos nuevos en la pista de pegado (`"13th Dec 26"`, `"Dec. 13, 2026"`, `"06-Dec-26 – 11-Dec-26 LV"`).

### 18.5 Decisiones deliberadas — lo que la v3.9 NO hace (y por qué)
- **Nombres de ciudad como destino (`"Barcelona"`, `"London"`): no se interpretan.** `"London"` puede ser LHR, LGW o STN y `"New York"` JFK o EWR; elegir mal movería la hora del vuelo. Mejor avisar que adivinar (ver §18.4).
- **Códigos `SAB` y `HOL`: no se añaden.** Son ambiguos y no están verificados contra el roster real (SAB podría ser sabbatical, HOL otra cosa). Quedan como no interpretados, con el motivo y las horas a la vista.
- **AM/PM (`"8:15 AM"`) y horas con `h` (`"0815h"`): no se añaden.** El roster de Emirates es de 24 h; aceptar AM/PM invitaría a errores de 12 h. Quedan como no interpretados por la red de seguridad, no en silencio.
- **El año del rango corto con punto (`"06 to 11 Dec. 27 LV"`)** se hereda de los marcadores de fecha del propio rango (el patrón día-primero ya lee `"Dec. 27"`), así que importa 2027 aunque el separador mes-año del rango corto no lo lea directamente.

### 18.6 Pruebas nuevas del ciclo 10 (73 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo10.mjs    # 36 PASS — ordinales 13th/1st/2nd/3rd,
                                   #   fechas con punto (Dec. 13, 2026 /
                                   #   13. Dec / 13 Dec. / 13. Dec.),
                                   #   rangos con guion, guion largo,
                                   #   rango corto, rango XX, cabecera con
                                   #   guion, rango con fechas con punto,
                                   #   rango corto 2027, avión 77W/(77W)/
                                   #   A359, EK-185, EK185A, EK0185, RPT
                                   #   0645/06:45, ruta DXB - BCN, red de
                                   #   seguridad (Barcelona, 0815h, AM/PM,
                                   #   SAB, HOL), diciembre 2026, .ics v3.9
node test-rostercal-ciclo10-ui.mjs # 37 PASS — pegar 13th Dec (1 vuelo),
                                   #   pegar rango con guion y rango corto
                                   #   (6 eventos), pegar destino Barcelona
                                   #   (0 eventos, aviso "parece un vuelo",
                                   #   Importar desactivado), pegar RPT
                                   #   0645, pista de index.html, archivos
                                   #   del service worker, IDs, manifest,
                                   #   versión v3.9
```
- Total acumulado: **609 comprobaciones (536 + 73), 0 fallos.** Las 18 suites en verde tras los cambios.
- Al subir la versión a v3.9, las comprobaciones antiguas que fijaban v3.8 (pie, caché del service worker, PRODID) se actualizaron a v3.9 como en los ciclos anteriores; eran pins de versión, no regresiones. Las cabeceras históricas de cada suite (`"Ciclo 9 — pruebas del parser (v3.8)"`) se dejaron como estaban.
- Rendimiento: parsear diciembre 2026 tarda **~9,2 ms** (200 repeticiones; igual que el ciclo 9). App completa ~138 KB (carpeta entera con pruebas ~375 KB). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.9 (PRODID v3.9, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 18.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 10** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.9**, pruebas **609**, aeropuertos **201**, y se añaden `test-rostercal-ciclo10.mjs` y `test-rostercal-ciclo10-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.9.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 19. Ciclo 11 (misma noche) — v3.10: sufijo "hrs", fecha al final de la fila y Adelaida

La v3.9 tampoco se dio por terminada. Se probó el parser con una sonda de **20 formatos** que la v3.9 no había visto, y se cazaron **2 fallos reales** (los 2 graves y silenciosos: un vuelo entero perdido por "hrs" y otro perdido sin aviso por llevar la fecha al final). La sonda era un archivo temporal (`/tmp/probe-ciclo11.mjs`) y sus casos quedaron como pruebas fijas. Dos de los supuestos "fallos" de la sonda eran errores de mis propias expectativas, no del código (ver §19.3).

### 19.1 Grave — El sufijo "hrs" tras una hora borraba el vuelo entero
- `"13-Dec-26 06:45 hrs EK185 DXB 08:15 hrs BCN 12:50 hrs Duty End 13:20"` devolvía 0 eventos y el día salía como código `"HRS"` no reconocido. La causa: el regex de vuelos exige el destino justo detrás de la hora de salida, y `"08:15 hrs BCN"` lo rompía.
- **Arreglo:** al normalizar el texto, se quita el sufijo `hrs`/`hr`/`h` cuando va pegado a una hora (`"08:15 hrs"` → `"08:15"`, `"08:15h"` → `"08:15"`, `"0815h"` → `"0815"`). Es seguro: el sufijo solo se quita tras una hora, y `"08:15 HKG"` no se toca (tras la H no hay límite de palabra, porque sigue la K de Hong Kong).
- **Decisión deliberada del ciclo 10, revertida a conciencia:** en el ciclo 10 se decidió no leer `"0815h"` (se dejaba como no interpretado). Ese criterio agrupaba el sufijo "h" con el AM/PM, pero el razonamiento no vale para "h": el AM/PM puede mover la hora 12 horas, mientras que "h"/"hrs" es una hora de 24 h sin ninguna ambigüedad. Perder un vuelo real por eso era peor que leerlo. El AM/PM sigue sin leerse (el roster de Emirates es de 24 h). La prueba del ciclo 10 que fijaba ese comportamiento se actualizó con el motivo documentado, no en silencio.

### 19.2 Grave — La fecha al final de la línea perdía el vuelo EN SILENCIO
- `"185 DXB 08:15 BCN 12:50 13-Dec-26"` (columnas reordenadas al copiar de un PDF: la fecha va al final) devolvía 0 eventos y **0 avisos**: el texto anterior a la primera fecha no pertenecía a ningún bloque y se descartaba.
- **Arreglo:** en `splitDayBlocks`, el texto anterior al primer marcador de fecha se añade al primer día si trae pinta de vuelo (aeropuerto + hora) o un código conocido; si es solo cabecera (`"My Roster"`, `"Staff No. ..."`, `"Emirates"`), se ignora como antes. Sin ese filtro, la cabecera haría que el primer día se marcara como código desconocido `"MY"`. Probado: `"My Roster\nStaff No. 497247\n185 DXB 08:15 BCN 12:50 13-Dec-26"` importa el vuelo el 13 dic sin avisos, y `"My Roster\n01-Dec-26 to 31-Dec-26\n01-Dec-26\n02-Dec-26 XX"` deja el 1 dic como sin asignación (no libre, no "MY") y el 2 dic como libre.

### 19.3 Errores de mi propia sonda (no del código)
- La vuelta del 13 dic sale de BCN a las 15:30 y llega a DXB el 14 dic a la 01:00, que son las **21:00Z del 13**, no del 14: mi expectativa pedía el 14 y el código tenía razón. La sonda se corrigió, no el código.
- Los eventos de vuelo se leen con `startUtc`/`endUtc` (y `depUTC`/`arrUTC`), no con `start`/`end`: los primeros "fallos" de la sonda eran campos `null` por leer el campo equivocado.

### 19.4 Lo que la sonda confirmó que ya funcionaba (sin tocar nada)
- Vuelos de 1 y 2 cifras (`EK1`, `EK85`) ya se leían.
- Avión tras la llegada (`"... BCN 12:50 B77W"`), asterisco de "previous day" (`"12:50*"`), duración de layover + hotel en la fila (`"Layover 25:05 Hotel Melia Sky"`), token `"25:05"` tras el fin de servicio, Duty End en la línea siguiente, día de semana tras la fecha, `"XX 00:01-24:00"`, minúsculas (`"xx"`), `"XX (Day Off)"`, dos patas separadas por `" / "` y bajo una sola fecha (página Trip), rango con guion cruzando el año (`"28-Dec-26 - 02-Jan-27 LV"`, 6 días).
- **Adelaida (ADL), DST de media hora:** enero (+10:30) llega 19:30Z y julio (+9:30) llega 20:30Z, exactos. La base IANA del propio iPhone resuelve el cambio sin offsets fijos.

### 19.5 Pruebas nuevas del ciclo 11 (63 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo11.mjs    # 28 PASS — EK1/EK85, "hrs"/"h", fecha al
                                   #   final, cabecera "My Roster", avión
                                   #   tras la llegada, asterisco, layover
                                   #   + hotel, "25:05", ADL ene/jul, dos
                                   #   patas con "/" y bajo una fecha,
                                   #   Duty End en otra línea, rango que
                                   #   cruza el año, controles SAB/AM/PM,
                                   #   diciembre 2026, .ics v3.10
node test-rostercal-ciclo11-ui.mjs # 35 PASS — pegar "hrs", pegar fecha al
                                   #   final, pegar cabecera + fecha al
                                   #   final, pegar cabecera de mes, pista
                                   #   de index.html, versión v3.10
```
- Total acumulado: **672 comprobaciones (609 + 63), 0 fallos.** Las 20 suites en verde tras los cambios.
- Al subir la versión a v3.10, las comprobaciones antiguas que fijaban v3.9 (pie, caché del service worker, PRODID) se actualizaron a v3.10 como en los ciclos anteriores; eran pins de versión, no regresiones. Las cabeceras históricas de cada suite se dejaron como estaban.
- Rendimiento: parsear diciembre 2026 tarda **~8,8 ms** (200 repeticiones; igual que el ciclo 10). App completa ~143 KB (carpeta entera con pruebas ~484 KB). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.10 (PRODID v3.10, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).
- La pista de `index.html` ya menciona los formatos nuevos (`"08:15 hrs"`, fecha al final de la fila).

### 19.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 11** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.10**, pruebas **672**, aeropuertos **201**, y se añaden `test-rostercal-ciclo11.mjs` y `test-rostercal-ciclo11-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.10.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 20. Ciclo 12 (misma noche) — v3.11: app y correo de Emirates, más códigos, y el fin de las pérdidas silenciosas

La v3.10 tampoco se dio por terminada. Se probó el parser con una sonda de **34 formatos** de la app de Emirates y del correo de confirmación que la v3.10 no había visto, y se cazaron **2 pérdidas silenciosas reales** (0 eventos, 0 avisos, día listado como "sin asignación") más 4 fallos visibles. La sonda era un archivo temporal (`/tmp/probe-ciclo12.mjs`) y sus casos quedaron como pruebas fijas (44 de parser + 43 de interfaz). Al final de la sonda: **0/34 casos silenciosos**.

### 20.1 Grave y silencioso — El correo en lenguaje natural perdía el vuelo sin avisar
- `"Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 and arrives at 12:50."` devolvía 0 eventos y **0 avisos**: el destino viene con el nombre de la ciudad (no con el código IATA) y todas las señales de vuelo estaban ANTES de la fecha, así que el texto previo al primer marcador se descartaba y el día quedaba como "sin asignación".
- **Arreglo (dos partes):** (a) en `splitDayBlocks`, el texto previo a la primera fecha se añade al primer día también si trae número EK o la palabra FLIGHT/VUELO (antes solo valía aeropuerto + hora, y aquí las horas están DESPUÉS de la fecha). La cabecera de la tabla (`"... Departure Flight No. Station Time ..."`) también trae FLIGHT, así que se excluye por "STATION" y "FLIGHT NO". (b) En el paso 3, el motivo "parece un vuelo" va ahora ANTES que el de código desconocido, y basta 1 hora con FLIGHT/VUELO o DEP/ARR (antes hacían falta 2): sin esto, el correo se marcaba como "código YOUR no reconocido", que no dice nada.
- El vuelo NO se importa: la ruta por nombre de ciudad no se interpreta a propósito (Londres puede ser LHR, LGW o STN). Lo que cambia es que la usuaria lo VE (aviso "parece un vuelo", botón Importar desactivado) en vez de perderlo en silencio.

### 20.2 Grave y silencioso — El detalle Trip multilínea con la ruta arriba
- `"Trip 6185 / DXB-BCN / EK185 / Departure: 13 Dec 2026, 08:15 / Arrival: 13 Dec 2026, 12:50 / Report: 06:45"` devolvía 0 eventos y 0 avisos: las líneas etiquetadas no traen el código (solo fecha y hora); el código viene de la ruta "DXB-BCN" de la línea de arriba.
- **Arreglo:** `normalizeLabelledFlights()` ahora resuelve el código desde la ruta cercana (`DXB-BCN`, o `DXB to BCN`) cuando la línea etiquetada no lo trae, y sintetiza `EK185 DXB 08:15 BCN 12:50` tras la fecha de salida. El vuelo se importa entero (02:45Z→11:50Z, con el report) y no queda día fantasma al día siguiente (la fecha de llegada se quita de la línea Arrival, como ya se hacía).
- El mismo normalizador ahora entiende `Departure:`/`Arrival:` (también `Dep`/`Arr`, `Salida`/`Llegada`) en una línea o en varias, con palabra extra tras la etiqueta (`"Report time:"`, `"Duty End time:"`, `"E-Gate closes"`), y la forma con ciudad entre paréntesis (`"13 Dec 2026 — EK185 — Dubai (DXB) 08:15 → Barcelona (BCN) 12:50"` → forma compacta; antes se marcaba como código "DUBAI" no reconocido).

### 20.3 La ruta con Dep/Arr se sintetizaba dos veces y enterraba el Report
- `"EK185 | DXB-BCN | 13 Dec 2026 | Dep 08:15 | Arr 12:50 | Report 06:45"` creaba 1 evento, pero empezaba en la salida (04:15Z) en vez de en el report (02:45Z): la forma par y la forma ruta insertaban el mismo vuelo dos veces en la misma línea y el "Report 06:45" quedaba enterrado tras el duplicado.
- **Arreglo:** la forma ruta salta las líneas que la forma par ya procesó (`handledLines`). Ahora el evento empieza en el report (02:45Z).

### 20.4 Dos horas sueltas tras un código conocido no se leían
- `"16 Dec 2026 CBT 08:00 12:00"` (columnas reordenadas al copiar de un PDF) se marcaba como "no trae horas": el paso 2 solo leía rangos con guion (`"08:00-12:00"`).
- **Arreglo:** con exactamente dos horas con dos puntos en el día tras un código conocido, son inicio y fin (mismo `makeTimedDuty` que el rango, incluido el cruce de medianoche). Con 3 horas o sin horas, sigue sin interpretarse sin adivinar.

### 20.5 Códigos nuevos (14) y el caso MED, que era una trampa
- **Día completo:** ANN (vacaciones anuales), ML (baja médica), PL (permiso parental), COMP (día compensatorio), PH (día festivo), UL (permiso sin sueldo).
- **Formación:** CBT (por ordenador), ELRN (en línea), LPC (chequeo de competencia), OPC, REC (recurrente), CHK (chequeo).
- **Duty general:** FAM (vuelo de familiarización), OBS (vuelo de observación).
- **MED se añadió como "Cita médica" y rompió el test del ciclo 9: MED es el aeropuerto de Medina, no un código.** Se quitó: un día con MED solo queda como sin asignación, y con horas se marca como "parece un vuelo". La tabla queda en **102 códigos** (88 + 14). Ninguno de los 14 nuevos colisiona con un aeropuerto (comprobado contra `airports.js`).

### 20.6 Pruebas nuevas del ciclo 12 (87 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo12.mjs    # 44 PASS — correo Departure/Arrival,
                                   #   Trip multilínea, ruta+Dep/Arr+Report,
                                   #   ciudad entre paréntesis, correo natural
                                   #   (aviso), prosa FLIGHT+1 hora, cabecera
                                   #   Print, 14 códigos nuevos, MED es
                                   #   Medina, Report time / E-Gate closes,
                                   #   CBT con horas sueltas, diciembre 2026,
                                   #   .ics v3.11
node test-rostercal-ciclo12-ui.mjs # 43 PASS — pegar correo/Trip/natural/
                                   #   ruta+Dep/Arr, CBT con horas sueltas,
                                   #   cabecera Print, pista de index.html,
                                   #   versión v3.11
```
- Total acumulado: **759 comprobaciones (672 + 87), 0 fallos.** Las 22 suites en verde tras los cambios.
- Al subir la versión a v3.11, las comprobaciones antiguas que fijaban v3.10 (pie, caché del service worker, PRODID) se actualizaron a v3.11 como en los ciclos anteriores; eran pins de versión, no regresiones. Las cabeceras históricas de cada suite se dejaron como estaban.
- Rendimiento: parsear diciembre 2026 tarda **~9,1 ms** (200 repeticiones; parecido al ciclo 11). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.11 (PRODID v3.11, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).
- La pista de `index.html` ya menciona los formatos nuevos (`Departure/Arrival`, `Dep/Arr`, ciudad entre paréntesis).

### 20.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 12** (bloqueo por permiso 403 de la app de GitHub, ver §9.4). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.11**, pruebas **759**, aeropuertos **201**, códigos **102**, y se añaden `test-rostercal-ciclo12.mjs` y `test-rostercal-ciclo12-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.11.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 21. Ciclo 13 (misma noche) — v3.12: horas AM/PM y accesibilidad del resultado

La v3.11 tampoco se dio por terminada. Se probó el parser con una sonda de **17 formatos** que la v3.11 no había visto (7 pasaban, 8 fallaban, 2 eran errores de mi propia sonda), y se cazaron **2 fallos reales** (uno de ellos con 2 sub-fallos, todos reproducidos antes de arreglarlos), además de una mejora de accesibilidad.

### 21.1 Grave — Las horas AM/PM perdían el vuelo
- `"13-Dec-26 EK185 DXB 08:15 PM BCN 12:50 AM"` devolvía 0 eventos: el parser solo entendía 24 h y el día quedaba como "parece un vuelo" (avisado, pero sin importar nada). El propio motivo de "parece un vuelo" ya mencionaba AM/PM como posible causa, pero el formato no se leía. Lo mismo con `"8:15pm"`, `"08:15 a. m."`, `"8 PM"`, el report con PM (`"Report 06:45 PM"`) y el etiquetado (`"Departure: 13 Dec 2026, 08:15 PM"`).
- **Arreglo:** `normalizeAmPm()` convierte las horas de 12 h a 24 h al normalizar el texto, antes de que el parser lo vea (en la misma cadena donde ya se quitaba el sufijo `hrs`). `"12:00 AM"` es medianoche (00:00) y `"12:00 PM"` es mediodía (12:00). Ahora: EK185 08:15 PM DXB → 16:15Z, llegada 00:50 BCN → 23:50Z 13 dic; report 06:45 PM → el evento empieza 14:45Z.

### 21.2 Grave — "15:30 PM" y el punto colgante de "a. m."
- **"15:30 PM"** (sufijo que contradice la hora): la primera versión de `normalizeAmPm` dejaba el texto tal cual cuando la hora no era de 12 h, y el `"PM"` quedaba entre la hora y el destino: el vuelo se perdía. **Arreglo:** si la hora es válida en 24 h (13–23), el sufijo se quita y se lee como 24 h (`"15:30 PM"` → 15:30 = 11:30Z). Solo una hora inválida en ambos formatos se deja sin tocar y cae como no interpretada.
- **"08:15 a. m."**: el punto final se quedaba colgando (`"08:15."`) porque tras `"a. m."` viene un espacio y entre `"."` y `" "` no hay límite de palabra, así que el `\b` del regex no cerraba el sufijo. **Arreglo:** el final del sufijo es `(?![A-Za-z])` en vez de `\b`, en las dos formas (con y sin minutos).
- **"185 PM"** no se lee como la hora "85 PM": las guardas del carácter previo lo impiden, y el día queda avisado como "parece un vuelo" sin inventar nada (ese formato no es real: el "PM" cuelga del número, no de una hora).

### 21.3 Medio — "DAY 1 (AM)" no se toca
- La formación `"AJA1 ... DAY 1 (AM) 06:45-15:30"` sigue en 02:45Z y la de tarde `"(PM) 13:00-21:30"` en 09:00Z: el AM/PM del título no desplaza las horas, porque la conversión exige una hora justo delante del sufijo. Y una AJA con `(AM)` y sin horas no inventa una hora a la 1 AM. Probado en la sonda.

### 21.4 Accesibilidad — El resultado se anuncia a los lectores de pantalla
- El resumen (`#summary`) y los avisos (`#warnings`) de la vista previa no se anunciaban: el toast sí tiene `aria-live`, pero el contenido que importa (cuántos eventos, qué tramos no se interpretaron) no. **Arreglo:** ambos llevan `aria-live="polite"` en `index.html`. La pista de formatos menciona además el AM/PM (`08:15 PM`).

### 21.5 Pines antiguos actualizados (no son regresiones)
- Dos pruebas de los ciclos 10 y 11 fijaban que el AM/PM **no** se leyera (`"AM/PM: 0 eventos y aviso"`, `"AM/PM sigue sin leerse"`): eran pines deliberados de entonces y se actualizaron al nuevo comportamiento, igual que se hizo en ciclos anteriores con el sufijo `h` y con los pins de versión.
- Las 31 comprobaciones antiguas que fijaban la versión v3.11 (pie de `index.html`, caché del service worker, PRODID del .ics) se actualizaron a v3.12. Eran pins de versión, no regresiones: ningún otro check antiguo falló.

### 21.6 Pruebas nuevas del ciclo 13 (65 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo13.mjs    # 29 PASS — AM/PM (con/sin espacio,
                                   #   a. m. con puntos, 12 AM/PM, 8 PM,
                                   #   report y duty con PM, etiquetado
                                   #   con PM, "15:30 PM", "185 PM", AJA
                                   #   con (AM)/(PM), diciembre 2026,
                                   #   .ics v3.12
node test-rostercal-ciclo13-ui.mjs # 36 PASS — pegar AM/PM, a. m. con
                                   #   puntos, 15:30 PM, correo natural
                                   #   con PM (avisa, no importa), pista
                                   #   AM/PM, aria-live en resumen y
                                   #   avisos, versión v3.12
```
- Total acumulado: **824 comprobaciones (759 + 65), 0 fallos.** Las 24 suites en verde tras los cambios.
- Rendimiento: parsear diciembre 2026 tarda **~9,3 ms** (200 repeticiones; parecido al ciclo 12). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.12 (PRODID v3.12, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).
- La sonda del ciclo 13 quedó en 17/17 tras los arreglos; dos de sus casos eran errores míos de expectativa (la hora de una cifra `8:15` ya funcionaba y el resumen de AJA1 no lleva el código en el título), no fallos del código.

### 21.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 13** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.12**, pruebas **824**, aeropuertos **201**, códigos **102**, y se añaden `test-rostercal-ciclo13.mjs` y `test-rostercal-ciclo13-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.12.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 22. Ciclo 14 (misma noche) — v3.13: horas con "h", código SL, fin de servicio en orden inverso y etiquetas Departs/Arrives

La v3.12 tampoco se dio por terminada. Se probó el parser con tres sondas de formatos plausibles que la v3.12 no había visto (21 + 13 + 7 casos: 38 pasaban, 3 fallaban) y se cazaron **5 fallos reales** (todos reproducidos antes de arreglarlos), además de una mejora de interfaz.

### 22.1 Grave — Las horas con "h" perdían el vuelo
- `"13-Dec-26 EK185 DXB 08h15 BCN 12h50"` devolvía 0 eventos: el parser solo entendía `:` o `.` como separador de hora. Lo mismo con el report (`"06h45"`).
- **Arreglo:** en la normalización del texto, `08h15` → `08:15` (solo horas de dos cifras con minutos válidos). `"08:15 HKG"` no se toca (tras la H viene una letra, no dos dígitos) y el `"11h17"` de `"Time Away 03d 11h17"` se convierte pero no se cuela como fin de servicio: va detrás del vuelo y queda fuera de su ventana de 3 h. Probado: EK383 DXB→HKG 04:15Z→11:05Z.

### 22.2 Grave — "SL" solo quedaba como código no reconocido
- `"13-Dec-26 SL"` (baja por enfermedad) no generaba evento: el día quedaba como no interpretado y no se importaba.
- **Arreglo:** `SL` añadido a la tabla como baja por enfermedad, día completo. La tabla pasa de 102 a **103 códigos**. El pin de la suite del ciclo 12 se actualizó (era un pin de la versión anterior, no una regresión).

### 22.3 Grave — Mi propio arreglo se comía el SL21 (cazado por las suites antiguas, no por la usuaria)
- Al añadir `SL` a la tabla, `"SL 21"` (el standby SL21 partido por un espacio) dejaba de recomponerse: `findCode` aceptaba `SL` como baja antes de probar la unión con el token siguiente, y el standby se perdía.
- **Arreglo:** en `findCode`, la unión de códigos partidos (`SQA`, `S`, `SO`, `SL` + número) se prueba ANTES de aceptar el token solo. Y se endureció la unión: el token siguiente debe ser solo dígitos (`"SL 08:00"` no se convierte en un standby SL0800; antes se quitaban los dos puntos y `"08:00"` colaba como `"0800"`). Las suites antiguas volvieron a verde sin tocar ninguna expectativa salvo el pin de 102→103 códigos.

### 22.4 Grave — El fin de servicio en orden inverso se perdía
- `"… BCN 12:50 13:20 07:35"` (fin de servicio antes que la duración, como reordena a veces una extracción de PDF) terminaba el evento en la llegada (11:50Z) en vez de en el fin de servicio (12:20Z): `dutyEndFromSegment` solo miraba la ÚLTIMA hora del segmento.
- **Arreglo:** con 2 horas como mucho en el segmento, se prueba cada una y vale la PRIMERA que cae en la ventana llegada..llegada+3 h; la duración, leída como hora, casi siempre cae antes de la llegada y la ventana la rechaza. El caso del autobús del ciclo 6 (`"… 07:35 13:20 Bus 15:00"`, 3 horas) sigue sin adivinarse y termina en la llegada. Probado además: dos horas en ventana (`13:20 14:00` → vale la primera, 12:20Z), solo duración (`07:35` → llegada) y una hora fuera de ventana (`18:00` → llegada).

### 22.5 Grave — "Departs"/"Arrives" y "Dep."/"Arr." rompían la ruta
- `"13-Dec-26 EK185 DXB Departs 08:15 BCN Arrives 12:50"` y `"DXB Dep. 08:15 BCN Arr. 12:50"` devolvían 0 eventos: la etiqueta quedaba entre el aeropuerto y la hora y el regex de vuelos exige que vayan juntos. El día quedaba como "parece un vuelo", avisado pero sin importar nada.
- **Arreglo:** en `normalizeLabelledFlights`, una normalización previa quita la etiqueta cuando va entre un código IATA y una hora (`DXB Departs 08:15` → `DXB 08:15`). También `Departure`/`Arrival` y `Salida`/`Llegada` en esa posición. `"Departure: 13 Dec 2026, 08:15"` (etiqueta primero, sin aeropuerto delante) no se toca y lo sigue resolviendo la forma par. Las ciudades con nombre (`"Departs Dubai 08:15"`) siguen avisando sin importarse: Londres puede ser LHR, LGW o STN.

### 22.6 Interfaz — Las casillas "Incluir" eran casi imposibles de tocar
- En la vista previa, las casillas tenían el tamaño por defecto del navegador (~13 px): con un mes entero de filas, marcar o desmarcar un evento en el iPhone era un ejercicio de puntería.
- **Arreglo:** `#preview input[type="checkbox"]` a 24 × 24 px con `accent-color`, como el resto de casillas de la app. La pista de formatos menciona además `08h15` y `Departs/Arrives`.

### 22.7 Pruebas nuevas del ciclo 14 (82 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo14.mjs     # 45 PASS — horas con h, SL/SL21,
                                    #   fin de servicio en orden inverso,
                                    #   Departs/Dep./Arrives/Arr.,
                                    #   cabecera staff, totales, dos meses,
                                    #   vuelo en 4 líneas, diciembre 2026,
                                    #   .ics v3.13
node test-rostercal-ciclo14-ui.mjs  # 37 PASS — pegar Departs/08h15/SL/
                                    #   SL 21, casillas de 24 px, pista de
                                    #   formatos, versión v3.13
```
- Total acumulado: **906 comprobaciones (824 + 82), 0 fallos.** Las 26 suites en verde tras los cambios.
- Las tres sondas quedaron en 21/21, 13/13 y 7/7 tras los arreglos; los casos que ya pasaban (minúsculas, `EK 185`, año con apóstrofo, día de semana en español, cabecera de staff, hotel detrás del vuelo, `Check-in`/`Briefing`, dos meses, totales, `OFF`/`AL`, tabs con celda vacía, `13-Dec-2026`, `EK85`, `RPT 0645`, layover con hotel, vuelo en varias líneas, avión al final) se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.
- Rendimiento: parsear diciembre 2026 tarda **~10,4 ms** (200 repeticiones; parecido al ciclo 13). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.13 (PRODID v3.13, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 22.8 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 14** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.13**, pruebas **906**, aeropuertos **201**, códigos **103**, y se añaden `test-rostercal-ciclo14.mjs` y `test-rostercal-ciclo14-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.13.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 23. Ciclo 15 (misma noche) — v3.14: AJA con espacio, hotel, fecha partida, report antes de la fecha, 27 aeropuertos y el cambio de hora

La v3.13 tampoco se dio por terminada. Se probó el parser con una sonda de 35 formatos plausibles que la v3.13 no había visto (31 pasaban, 4 fallaban) y se cazaron **5 fallos reales** (todos reproducidos antes de arreglarlos), además de documentar el comportamiento en el cambio de hora y de añadir 27 destinos de Emirates que faltaban.

### 23.1 Crítico — "ALOJAMIENTO" se importaba como vacaciones (y "ALWAYS" y "LVIV", también)

- `"14-Dec-26 Alojamiento Hotel Melia Sky Barcelona"` (la línea del hotel de la página Trip) creaba un evento de día completo "🏖️ Vacaciones (ALOJAMIENTO)": los patrones de `codeMetaFor` aceptaban cualquier palabra que empezara por `AL` o `LV` (`/^(AL|LV)/`). Lo mismo con `"ALWAYS"` o `"LVIV"`: una tripulante podía creer que libraba un día en el que en realidad tenía un viaje.
- **Arreglo:** los tres prefijos abiertos se endurecen: `AL`/`LV` exigen dígitos detrás (`AL1`, `LV2`), `SBY` y familia admiten solo dígitos o guion+dígitos (`SBY12`, `SBY-1`), y `XX` admite una sola letra o dígito detrás (`XX1`). Los códigos exactos (`AL`, `LV`, `XX`, `SBY`...) ya los cubre la tabla, así que nada real se pierde. Probado: `AL1`/`LV2`/`XX1` siguen siendo libres; `ALWAYS` queda como sin asignación (palabra de 6 letras, fuera del radar de códigos desconocidos de 2–5 letras) y `LVIV` como código no reconocido, con aviso. Limitación conocida: las palabras desconocidas de 6+ letras no se marcan como no interpretadas (una ciudad o un hotel de 6+ letras no es un código); lo importante es que ya no crean un falso libre.

### 23.2 Grave — "AJA 1" con espacio perdía el día de formación

- `"16-Dec-26 AJA 1 ART OF SERVICE 06:45-15:30"` (como parte a veces una extracción de PDF) quedaba como código `"AJA"` no reconocido: `findCode` solo recomponía `SQA`/`S`/`SO`/`SL` partidos.
- **Arreglo:** en `findCode`, la unión `AJA`/`AYA` + un dígito se prueba ANTES de aceptar el token solo, igual que con `SQA`/`S`/`SO`/`SL`. Probado: `AJA 1` → 02:45Z–11:30Z, `AYA 2` → 03:00Z–11:30Z, `AJA1` pegado igual que antes, `AJA` solo sin dígito sigue sin interpretarse (no se inventa).

### 23.3 Grave — La línea del hotel marcaba el día como código "HOTEL" no reconocido

- `"14-Dec-26 Hotel Melia Sky Barcelona"` en su propio día (página Trip) se marcaba como no interpretado con el código `"HOTEL"`: un aviso que asustaba a la usuaria por un texto que no es un duty.
- **Arreglo:** en el paso 3 de `parseRoster`, un día cuyo código desconocido es `HOTEL`/`ACCOMMODATION`/`ALOJAMIENTO`/`MOTEL` y no trae rango de horas se salta en silencio: no es un duty, ni un libre, ni "sin asignación". Con horas detrás (`"Hotel ... 08:00-16:00"`), sí se revisa como duty. No se añadieron esas palabras a `NON_CODE_WORDS` (entonces el token siguiente, p. ej. `"MELIA"`, pasaría a ser el código desconocido). Limitación conocida: si la línea del hotel trajera además un código desconocido sin horas, también se saltaría; en la página Trip el hotel va en su propia línea, sin códigos.

### 23.4 Grave — La fecha partida en dos líneas rechazaba el roster entero

- `"13\nDec-26 EK185 DXB 08:15 BCN 12:50"` devolvía 0 eventos ("no dates found"): la fecha partida por una extracción de PDF no se recomponía.
- **Arreglo:** en la limpieza de `splitDayBlocks`, un día solo en una línea se junta con la línea siguiente si empieza por un mes y tras el mes viene un año o el final del texto. `"13\nDec 185 DXB..."` también se junta (el 185 es el vuelo, no el año: el año tiene que ser de 2 o 4 cifras), pero `"13\nDecember roster"` no (tras "December" no viene un dígito ni el final). Probado: dos fechas partidas seguidas dan 2 vuelos.

### 23.5 Grave — El report antes de la fecha se perdía en silencio

- `"06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50"` empezaba el evento en la salida (04:15Z) en vez de en el report (02:45Z): el texto anterior a la primera fecha se descartaba porque solo se adjuntaba si traía aeropuerto+hora, número EK o código conocido.
- **Arreglo:** el lead también se adjunta si trae una hora y el primer día trae un vuelo EK. La ventana de 30 min–4 h de `repFromBeforeFlight` sigue protegiendo: `"13:20 13-Dec-26 EK185..."` no se cuela como report y el evento empieza en la salida (04:15Z).

### 23.6 Sin bug, documentado — El cambio de hora (DST)

- La sonda probó la hora que no existe y la que ocurre dos veces: LHR 29 mar 2026 01:30 (salto 01:00→02:00) → 01:30Z, duración 6:30; LHR 25 oct 01:30 (dos veces) → 01:30Z; JFK 8 mar 02:30 (no existe) → 06:30Z; JFK 1 nov 01:30 (dos veces) → 05:30Z; SYD 5 abr 02:30 (dos veces) → 16:30Z del 4 abr; AKL 5 abr 02:30 → 14:30Z del 4 abr. Es la primera interpretación de Node, sin error: la hora local es ambigua en el roster y no hay forma de saber cuál es la buena. No se toca.
- Los vuelos reales del día del cambio duran una hora menos o más según el lado, y ahora queda fijado en pruebas: EK185 DXB→BCN 29 mar 2026 (CEST) llega 10:50Z y dura 6:35, frente a 11:50Z y 7:35 el 28 mar (CET); EK001 DXB→LHR 29 mar (BST) llega 11:00Z y dura 7:00, frente a 12:00Z y 8:00 el 28 mar (GMT); 25 oct (vuelta a GMT) vuelve a 12:00Z y 8:00; EK201 DXB→JFK 8 mar (EDT) llega 18:45Z y dura 14:10, frente a 19:45Z y 15:10 el 7 mar (EST); 1 nov (vuelta a EST) vuelve a 19:45Z y 15:10.

### 23.7 Aeropuertos — 27 destinos de Emirates que faltaban (201 → 228)

- Verificados contra el índice de rutas de Emirates: AGP Málaga, PMI Palma, IBZ Ibiza, MRS Marsella, OTP Bucarest, SOF Sofía, BEG Belgrado, KEF Reikiavik, GYD Bakú, KZN Kazán, MRV Mineralnye Vody, OVB Novosibirsk, KUF Samara, AER Sochi, UFA Ufá, SVX Ekaterimburgo, MCX Majachkalá, VOG Volgogrado, ESB Ankara, DLM Dalaman, ADB Esmirna, LPA Gran Canaria, TFS Tenerife Sur, FUE Fuerteventura, SVQ Sevilla, FAO Faro, VKO Moscú Vnukovo. Un vuelo a cualquiera de ellos se perdía por aeropuerto desconocido.
- Cada zona se verificó con Node (`Intl`): AGP/PMI/IBZ/SVQ Europe/Madrid, MRS Europe/Paris, OTP Europe/Bucharest, SOF Europe/Sofia, BEG Europe/Belgrade, KEF Atlantic/Reykjavik, GYD Asia/Baku, KZN/MRV/AER/MCX/VOG/VKO Europe/Moscow (VOG es Europe/Volgograd), OVB Asia/Novosibirsk, KUF Europe/Samara, UFA/SVX Asia/Yekaterinburg, ESB/DLM/ADB Europe/Istanbul, LPA/TFS/FUE Atlantic/Canary, FAO Europe/Lisbon. Probado: un vuelo DXB→cada destino con llegada local 12:50 en diciembre da la UTC esperada (KEF/LPA/TFS/FUE/FAO 12:50Z, AGP/IBZ/PMI/SVQ/MRS 11:50Z, OTP/SOF 10:50Z, BEG 11:50Z, GYD/KUF 08:50Z, ADB/DLM/ESB/AER/KZN/MCX/MRV/VKO/VOG 09:50Z, OVB 05:50Z, SVX/UFA 07:50Z). Ninguno choca con un código de duty.
- No se añadieron a propósito: BIO Bilbao, FNC Funchal, NGO Nagoya (rutas terminadas), PKX Pekín Daxing (Emirates vuela a PEK), TZX Trabzon, BAK (GYD es el código actual).

### 23.8 Un número de viaje suelto ya no se lee como formación

- `"13-Dec-26 382"` quedaba como no interpretado: el patrón `^38\d` de `codeMetaFor` leía el "382" como código de formación. Ningún código real es solo 3 dígitos.
- **Arreglo:** `findCode` salta también los tokens de 3 dígitos puros (ya saltaba los de 1, 2 y 4). El día queda como "sin asignación", que es lo honesto: no hay información de duty. Probado: `"13-Dec-26 Trip 382"` igual.

### 23.9 Pruebas nuevas del ciclo 15 (139 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo15.mjs     # 100 PASS — AJA 1/AYA 2 con espacio,
                                    #   hotel solo (y con horas), fecha
                                    #   partida en dos líneas, report antes
                                    #   de la fecha, vuelos reales el día
                                    #   del cambio de hora, hora que no
                                    #   existe o que ocurre dos veces,
                                    #   27 aeropuertos nuevos, prefijos
                                    #   AL/LV/XX/SBY, "382", diciembre 2026,
                                    #   .ics v3.14
node test-rostercal-ciclo15-ui.mjs  # 39 PASS — pegar AJA 1/hotel/fecha
                                    #   partida/report antes/ALWAYS/
                                    #   ALOJAMIENTO, pista de formatos,
                                    #   versión v3.14
```
- Total acumulado: **1045 comprobaciones (906 + 139), 0 fallos.** Las 28 suites en verde tras los cambios.
- La sonda quedó en 35/35 tras los arreglos; los casos que ya pasaban (minúsculas, horas sin dos puntos, hora de un dígito, rango XX cruzando de mes, año nuevo sin año, report 23:30 para un vuelo de 00:30, Excel con celdas vacías, `OFF`, hora no válida 24:00, vuelo sin "EK", líneas duplicadas, standby cruzando la medianoche, hotel tras el último vuelo, layover de 7 y 8 días, vuelo a las 00:05, report y fin de servicio etiquetados, turnaround con report en el segundo tramo, `BOM`/espacios extra, día en blanco en un pegado de mes completo) se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.13 a v3.14 y el pin de aeropuertos de 201 a 228 (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.14 (PRODID v3.14, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora la fecha partida en dos líneas, el código con espacio (`AJA 1`) y que las líneas del hotel de la página Trip se ignoran.

### 23.10 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 15** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.14**, pruebas **1045**, aeropuertos **228**, códigos **103**, y se añaden `test-rostercal-ciclo15.mjs` y `test-rostercal-ciclo15-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.14.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 24. Ciclo 16 (misma noche) — v3.15: vuelos cancelados, retrasos, horas con zona, fechas 13/12, ruta primero, ANL/SIC/VAC/TOIL, CKG/SSH y el cruce a enero

La v3.14 tampoco se dio por terminada. Se probó el parser con una sonda de 35 formatos plausibles que la v3.14 no había visto y se cazaron **10 fallos reales** (todos reproducidos antes de arreglarlos), además de añadir 4 códigos y 2 aeropuertos que faltaban.

### 24.1 Crítico — Un vuelo cancelado se importaba como si volara

- `"13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED"`, `"13-Dec-26 CANCELLED EK185 DXB 08:15 BCN 12:50"` y `"13-Dec-26 EK185 DXB 08:15 BCN 12:50 Cancelado"` se importaban como un vuelo normal, sin ningún aviso: la usuaria creería que vuela un día que no vuela, iría al aeropuerto y perdería el día.
- **Arreglo:** en `extractFlights`, antes de aceptar un vuelo se busca el marcador de cancelación (`CANCELLED`, `CANCELADO/A/OS/AS`, `CNX`, `CNCL`) pegado al número de ESTE vuelo antes de él o justo detrás de su llegada o fin de servicio. El vuelo cancelado NO se importa: se registra en un nuevo array `cancelled` de `parseRoster` (no en `unparsed`, así que no bloquea el resto del mes) y el día no se lista como "sin asignación". La interfaz muestra una caja gris propia: "Vuelos cancelados (N) — no se importan". El marcador detrás se busca solo en los primeros 60 caracteres del segmento y con dos guardas: que no haya otro número EK por en medio (si el cancelado es el segundo tramo, el primero no se cancela) y que no haya una palabra de formación (`TRG`, `CRM`, `AJA`, `AYA`, `TRAINING`, `REFRESHER`): un "Training CANCELLED" al final del día no cancela el vuelo. Probado: cancelado detrás, antes, en español, con `CNX`, con fin de servicio, junto a un vuelo válido del mismo mes (se importa el válido), con la 2ª pata de un turnaround cancelada (vuela la 1ª, sin layover inventado) y con la formación cancelada (el vuelo vuela).
- **Trampa en el primer arreglo:** la comprobación "antes" miraba solo `segBefore`, que termina justo ANTES del vuelo y nunca contiene el `EK185`: "CANCELLED EK185..." cruza el límite y seguía importándose. La sonda lo cazó; ahora se prueba contra `segBefore` + el principio del propio match.

### 24.2 Grave — Un retraso se importaba con las horas viejas en silencio

- `"13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED 09:30"` importaba el vuelo con las horas del roster sin avisar de nada.
- **Arreglo:** el mismo mecanismo de los cancelados (marcador pegado al número antes o justo detrás, sin otro vuelo por en medio) añade un aviso ámbar: "marca retraso (DELAYED) en el roster. Las horas importadas son las del roster; verifica la hora real de salida antes de ir al aeropuerto". Las horas importadas son las del roster porque la hora nueva del retraso no se conoce con seguridad. Probado: `DELAYED` detrás y antes, `Retrasado` en español, y cancelado + retrasado en el mismo mes (el aviso es solo del vuelo retrasado).

### 24.3 Grave — Las horas con sufijo de zona se perdían enteras

- `"08:15 GST"`, `"12:50 CET"`, `"08:15 +04"` y `"12:50 (GMT+1)"` rompían la lectura de la hora y el vuelo desaparecía: 0 eventos, día como "parece un vuelo".
- **Arreglo:** en la limpieza de `splitDayBlocks`, el sufijo de zona se quita DESPUÉS de la hora (25 abreviaturas: `GST`, `CET`, `CEST`, `BST`, `GMT`, `UTC`, `EST`, `EDT`, `CST`, `CDT`, `PST`, `PDT`, `MST`, `MDT`, `JST`, `KST`, `AEDT`, `AEST`, `ACST`, `ACDT`, `NZDT`, `NZST`, `AST`, `EAT`, `SAST`, `WAT`, `CAT`, `MSK`, `PKT`, `WIB`, `WITA`, `WIT`; también `(GMT+1)`/`(UTC+04:00)` entre paréntesis y el offset de dos dígitos `+04`/`-05`). A propósito NO se quitan `IST` ni `HKT`: son los códigos de Estambul y Hong Kong, y quitarlos inventaría la ruta. Probado: `GST`/`CET` → 04:15Z–11:50Z, `+04`/`(GMT+1)` → igual, `(UTC+01:00)` → igual, `IST` → 0 vuelos y 1 sin interpretar (no se inventa), y el `+1` de día siguiente se conserva (`EK186 ... 01:00 +1` llega 21:00Z el 14 dic).

### 24.4 Grave — La fecha numérica sin año rechazaba el roster entero

- `"13/12 EK185 DXB 08:15 BCN 12:50"` y `"13.12 EK185 DXB 08:15 BCN 12:50"` devolvían 0 eventos ("no dates found"): el formato numérico sin año no existía.
- **Arreglo:** nuevo patrón B2 en `findDateMarkers`: `DD/MM` sin año (la barra nunca es separador de hora) y `DD.MM` sin año solo al principio de una línea (el punto SÍ es separador de hora: una "Duración 03.05" en medio de la fila no puede crear un 3 de mayo fantasma). El año se hereda del contexto. Probado: `13/12` y `13.12` → 2026-12-13 04:15Z, dos fechas seguidas, `13/12/2026` con año sigue igual, `12/13` (mes 13) no es fecha, y la duración `03.05` no crea ningún día fantasma.

### 24.5 Grave — El cruce diciembre → enero sin año caía en el año anterior

- `"01/01 EK188 BCN 20:40 DXB 06:10"` y `"01-Jan EK188..."` sin año caían en 2026-01-01 en vez de en 2027-01-01: el preajuste `runMonth = markers[0].mo` ponía enero antes del bucle y la comprobación del cambio de año (`runMonth === 11 && mk.mo === 0`) nunca se disparaba.
- **Arreglo:** se quita el preajuste. Es redundante: el bucle ya asigna `runMonth` en cada marcador con mes, y los marcadores de solo día (mes nulo) no lo activaban. Probado: `01/01`, `01-Jan` y `13-Dec + 01-Jan` sin año → 2026 y 2027. Es el mismo fallo que en el ciclo 4 se había arreglado solo para fechas con año; ahora queda cubierto también sin año.

### 24.6 Grave — La ruta primero y los guiones como separadores se perdían

- `"DXB→BCN 08:15-12:50 EK185"` (ruta primero, número al final) y `"13-Dec-26 — EK185 — DXB 08:15 — BCN 12:50"` (guiones largos como separadores) devolvían 0 eventos.
- **Arreglo:** en la limpieza, `normalizeLabelledFlights` reescribe `AAA-BBB HH:MM-HH:MM EK<num>` a `EK<num> AAA HH:MM BBB HH:MM`, solo si los dos aeropuertos están en la tabla y las dos horas son válidas (si no, no se inventa nada: la ruta sin número EK queda como "parece un vuelo"); y los guiones ` - ` antes de `EK<num>` y después de `EK<num>` se quitan, sin tocar `"DXB - BCN"` (lo usa la ruta con guion) ni `"08:15 - 12:50"` (lo usan los rangos de horas). Probado: ruta primero con guion y con flecha, ruta sin EK, guiones como separadores, ruta con guion clásica y rango `06-Dec-26 - 11-Dec-26 LV` (sigue expandiendo 6 días).

### 24.7 Medio — Un rango de horas detrás de un vuelo se leía como fin de servicio

- `"13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTraining CANCELLED 14:00-16:00"` terminaba el evento del vuelo a las 13:00Z (el 14:00 de la formación) en vez de en la llegada (11:50Z): 1 h 10 min tarde.
- **Arreglo:** en `dutyEndFromSegment`, las horas que forman parte de un rango (`HH:MM-HH:MM`, en cualquier dirección) no cuentan como fin de servicio: ni el inicio del rango ni su final. Un fin de servicio es una hora suelta, nunca un rango. Probado: formación con rango detrás (termina en la llegada), fin de servicio real + rango de formación (termina 12:20Z) y fin de servicio en orden inverso (sigue 12:20Z).

### 24.8 Códigos nuevos y decisiones de no añadir

- Se añaden **ANL** (vacaciones anuales), **SIC** (baja por enfermedad), **VAC** (vacaciones) y **TOIL** (tiempo libre compensatorio), todos día completo libre. La tabla queda en **107 códigos**. Probado: cada uno da 1 evento libre de día completo.
- **No se añaden:** `MAT` (ambiguo; ya estaba fijado como sin interpretar en el ciclo 9), `PAT` (es el aeropuerto de Patna), `HOL`/`SAB` (decisión de los ciclos 9/10), `OF` (aparece en "ART OF SERVICE": queda como sin asignación, no como libre) ni `RST`. Probado: los cinco siguen sin interpretarse (o como sin asignación en el caso de `OF`).

### 24.9 Aeropuertos — CKG y SSH (228 → 230)

- Los dos únicos destinos de Emirates que faltaban: **CKG** Chongqing (`Asia/Shanghai`) y **SSH** Sharm el-Sheij (`Africa/Cairo`). Verificados con Node (`Intl`): CKG es +8 todo el año; SSH es +2 en invierno y +3 en verano (Egipto recuperó el horario de verano). Probado: DXB→CKG 09:00→20:30 da 05:00Z→12:30Z; DXB→SSH 09:00→11:00 da 05:00Z→09:00Z en enero y 05:00Z→08:00Z en julio.
- El test del ciclo 4 que usaba SSH como ejemplo de aeropuerto desconocido se actualizó a ZZZ (SSH ya está en la tabla; era un pin de la versión anterior, no una regresión).

### 24.10 Pruebas nuevas del ciclo 16 (108 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo16.mjs     # 61 PASS — cancelados (detrás,
                                    #   antes, español, CNX, con fin de
                                    #   servicio, turnaround, formación
                                    #   cancelada), retrasos, horas con
                                    #   sufijo de zona, fechas 13/12 y
                                    #   13.12, cruce a enero sin año, ruta
                                    #   primero, guiones, rangos que no son
                                    #   fin de servicio, ANL/SIC/VAC/TOIL,
                                    #   MAT/PAT/HOL/SAB/RST/OF, CKG/SSH con
                                    #   DST, diciembre 2026, .ics v3.15
node test-rostercal-ciclo16-ui.mjs  # 47 PASS — pegar cancelado (solo y
                                    #   con un vuelo válido), CANCELLED
                                    #   antes, GST/CET, 13/12, ruta primero,
                                    #   guiones, DELAYED, pista de formatos,
                                    #   versión v3.15
```
- Total acumulado: **1153 comprobaciones (1045 + 108), 0 fallos.** Las 30 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.14 a v3.15, el pin de aeropuertos de 228 a 230 y el de códigos de 103 a 107 (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.15 (PRODID v3.15, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP. La pista de `index.html` menciona ahora las fechas `13/12`, las horas con sufijo de zona (`08:15 GST`), la ruta con el número al final y que los vuelos cancelados no se importan; el consejo añade que un vuelo cancelado no se importa y que un retraso se avisa en ámbar.
- La sonda del ciclo 16 quedó en 35/35 tras los arreglos.

### 24.11 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 16** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.15**, pruebas **1153**, aeropuertos **230**, códigos **107**, y se añaden `test-rostercal-ciclo16.mjs` y `test-rostercal-ciclo16-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.15.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 25. Ciclo 17 (misma noche) — v3.16: sufijos de zona pegados, bus/hotel/puerta que no son fin de servicio ni report, y SDO

La v3.15 tampoco se dio por terminada. Se probó el parser con una sonda de 35 formatos plausibles que la v3.15 no había visto (24 pasaban, 11 fallaban) y se cazaron **9 fallos reales** (todos reproducidos antes de arreglarlos), además de actualizar dos pines de suites antiguas que documentaban una limitación ya superada.

### 25.1 Crítico — Los sufijos de zona pegados a la hora perdían el vuelo entero

- `"08:15 GMT+4"`, `"12:50 UTC+4"` y `"12:50 UTC+04:00"` devolvían 0 eventos: el sufijo de zona se quitaba pero quedaba el `"+4"` suelto, que rompía el regex de vuelos igual que la abreviatura sola. El día quedaba como "parece un vuelo".
- **Arreglo:** en la limpieza de `splitDayBlocks`, el offset solo se quita PEGADO a la abreviatura (`GMT+4`, `UTC+04:00`). Con espacio (`"GMT +1"`) no se toca, porque ese `+1` es el cambio de día de la llegada y el regex de vuelos lo usa como tal (probado: `EK186 ... 01:00 GMT +1` llega 21:00Z el 14 dic).

### 25.2 Grave — La hora zulú y "LT" perdían el vuelo entero

- `"08:15Z"` / `"12:50Z"` y `"08:15 LT"` devolvían 0 eventos: la `Z` va pegada a la hora y el regex exige un espacio tras ella; `LT` no estaba en la lista de sufijos.
- **Arreglo:** la `Z` se quita solo pegada a una hora válida y no seguida de otra letra (`"08:15 ZAR"` no se toca), y `LT` (local time) se añade a la lista de sufijos. Probado en mayúsculas y minúsculas.

### 25.3 Grave — La hora del autobús y del hotel se leía como fin de servicio

- `"... BCN 12:50 Bus 15:00"` y `"... BCN 12:50 Hotel check-in 15:00"` terminaban el evento a las 14:00Z en vez de en la llegada (11:50Z): 2 h 10 min tarde.
- **Arreglo:** en `dutyEndFromSegment`, las horas con etiqueta de autobús, hotel, check-in, recogida, traslado, lanzadera o puerta (`BUS`, `HOTEL`, `CHECK-IN`, `PICKUP`, `TRANSFER`, `SHUTTLE`, `GATE`) no cuentan como fin de servicio. Probado también con `Shuttle 15:00` y `Gate Close 07:15`.

### 25.4 Grave — "Duración + fin de servicio + autobús" ya no se pierde (limitación del ciclo 6, corregida)

- `"... BCN 12:50 07:35 13:20 Bus 15:00"` terminaba el evento en la llegada con aviso: con más de 2 horas en el segmento no se adivinaba. Ahora la duración (07:35) se excluye porque se conoce por las horas de salida y llegada, y la hora del autobús se salta por su etiqueta, así que el fin de servicio 13:20 sí se aplica: el evento termina 12:20Z, sin aviso.
- **Cambio de comportamiento documentado:** las suites de los ciclos 6 y 14 pinchaban el comportamiento viejo (terminar en la llegada + aviso) y se actualizaron al correcto. La hora del autobús nunca se convierte en fin de servicio. Si después de filtrar siguen quedando más de 2 horas sueltas sin explicar (`"07:35 13:20 14:00 15:00"`), el evento sigue terminando en la llegada con aviso, que es lo seguro.

### 25.5 Grave — El eGate se leía como report

- `"E-Gate 06:15 EK185 DXB 08:15 BCN 12:50"` empezaba el evento a las 02:15Z en vez de a la salida (04:15Z): la hora del eGate se colaba como report posicional. Lo mismo con el eGate detrás del vuelo (`"EK185 ... 12:50 E-Gate 06:15"`): empezaba 30 min antes.
- **Arreglo:** en `repFromBeforeFlight` y en el report posicional detrás del vuelo, las horas con etiqueta de puerta (`E-GATE`, `GATE`) se saltan. El eGate etiquetado ya lo recogía `GATE_RE` para la descripción, donde sigue quedando (`"eGate 06:15"`).

### 25.6 Código nuevo — SDO

- `"13-Dec-26 SDO"` (Scheduled Day Off, día libre programado) quedaba como código no reconocido y el día no se importaba. Se añade como día completo libre. La tabla queda en **108 códigos**. No choca con ningún aeropuerto de la tabla.

### 25.7 Decisiones de no añadir / no cambiar

- **LDO no se añade:** no hay base para saber qué es y añadirlo podría crear un falso libre. Queda como no interpretado, que es lo seguro.
- **El tope de layover se mantiene en 7 días:** una escala de más de 7 días no es una escala de un mismo viaje; son dos viajes distintos (o duties intermedios que no están en el pegado) y emparejarlos crearía un falso layover de 8 días. Los dos vuelos sí se importan. Probado: BCN 13 dic → BCN 21 dic no genera layover; el de 25:35 sí.
- **`IST` y `HKT` siguen sin quitarse** como sufijo de zona porque son códigos de aeropuerto y la ruta no se inventa.

### 25.8 Pruebas nuevas del ciclo 17 (96 comprobaciones, 0 fallos)
```bash
node test-rostercal-ciclo17.mjs     # 53 PASS — GMT+4/UTC+4/UTC+04:00,
                                    #   hora zulú, LT, GMT +1 con espacio,
                                    #   bus/hotel/shuttle/gate, duración +
                                    #   fin + bus, eGate como report, SDO,
                                    #   LDO, layover de 8 días, sonda del
                                    #   ciclo 17, diciembre 2026, .ics v3.16
node test-rostercal-ciclo17-ui.mjs  # 43 PASS — pegar GMT+4/08:15Z/LT,
                                    #   bus/hotel, duración + fin + bus,
                                    #   eGate antes y detrás, SDO,
                                    #   cancelado (regresión), pista de
                                    #   formatos, versión v3.16
```
- Total acumulado: **1249 comprobaciones (1153 + 96), 0 fallos.** Las 32 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.15 a v3.16 y el pin de códigos de 107 a 108 (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.16 (PRODID v3.16, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los sufijos `08:15 GMT+4` y `08:15Z`.
- Rendimiento: parsear diciembre 2026 tarda **~9,2 ms** (200 repeticiones; parecido al ciclo 16). El archivo `test-output.ics` lo generan las pruebas al correr y está en `.gitignore`: no se publica.
- La sonda del ciclo 17 quedó en 35/35 tras los arreglos; los casos que ya pasaban (día de semana en español, mes en minúsculas, hora de un dígito, horas peladas, `D/O`, `SBY 08:00-16:00`, `AJA1` solo con horas, hotel en la línea del vuelo, `Time Away`, `Block Hours`, llegada `(+1)`, `Dec 13 26`, `MAT`, EK201 el día del cambio de hora en JFK) se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.

### 25.9 Publicación — manifiesto del PR (actualizado, sigue bloqueado)
- **NO reintentado en el ciclo 17** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.16**, pruebas **1249**, aeropuertos **230**, códigos **108**, y se añaden `test-rostercal-ciclo17.mjs` y `test-rostercal-ciclo17-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.16.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 26. Ciclo 18 (misma noche) — v3.17: fechas con coma e ISO con puntos, report de la segunda fila del mismo día, etiquetas que no son report ni fin de servicio, y dos horas peladas tras el vuelo

La v3.16 tampoco se dio por terminada. Se probó el parser con una sonda de 46 formatos de pegado plausibles (vista Print / Trip, extracciones de PDF con columnas reordenadas, líneas de autobús, hotel y duraciones) y se cazaron **7 fallos reales** (todos reproducidos antes de arreglarlos), además de una reevaluación documentada de un caso de la sonda.

### 26.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"2026.12.13" (ISO con puntos) rechazaba el roster entero**: 0 eventos, "no dates". El formato ISO solo aceptaba `-` y `/` como separador; la segunda alternativa (día/mes/año) sí aceptaba el punto desde el ciclo 4, pero la primera (año/mes/día) no.
2. **"13 Dec, 2026": la coma tras el mes se comía el año.** El año se perdía y se heredaba del contexto en silencio — pegar en enero un roster de diciembre de 2026 lo fechaba en diciembre de 2027. También faltaba la coma tras el día ("13, Dec 2026").
3. **Dos filas del mismo día: el segundo vuelo perdía su report.** Al pegar dos filas del mismo día desde las páginas Trip ("13-Dec-26 06:45 185 ... 13:20 / 13-Dec-26 14:25 186 ..."), el EK186 empezaba en la salida (14:30Z) en vez de en su report (13:25Z): el report posicional solo valía para el primer vuelo del día, y tomar la última hora del segmento entero colaba el fin de servicio del tramo anterior (13:20) como report.
4. **"Time Away 03d 11h17" se leía como fin de servicio** (10:17Z en vez de la llegada, 09:00Z) y **"Time Away 02d 05h30" como report** (01:30Z). La "h" de "11h17" se normaliza a "11:17" antes de parsear, así que la etiqueta es la única pista de que es una duración, no una hora.
5. **"Check-in 05:15", "Bus 05:15", "Hotel 05:15", "Pickup 05:15", "Transfer 05:15" y "Shuttle 05:15" detrás de un vuelo se leían como report**: el evento empezaba 3 h antes (01:15Z en vez de 04:15Z), con la alarma sonando la noche anterior.
6. **"Hotel Melia Sky Barcelona 15:00" y "Accommodation Melia Sky Barcelona 15:00" se leían como fin de servicio** (14:00Z en vez de la llegada, 11:50Z): la etiqueta quedaba a 26 caracteres de la hora y la mirada atrás del filtro era de 24 caracteres; además `ACCOMMODATION` no estaba en la lista.
7. **Dos horas peladas tras el vuelo ("06:45 13:20", como puede reordenar las columnas una extracción de PDF): el report se perdía en silencio** y el evento empezaba en la salida (04:15Z en vez de 02:45Z). Solo valía una hora suelta detrás del vuelo.

### 26.2 Reevaluación documentada: "Check-in 05:15" detrás del vuelo SÍ es el report

El caso 5 de la sonda se reevaluó antes de arreglarlo: en Emirates el check-in **es** el report (la hora a la que la tripulación se presenta en el aeropuerto), y una hora de check-in 3 h antes de la salida, dentro de la ventana de report (30 min–4 h), **es** el report — la alarma debe sonar antes de las 05:15, no de las 08:15. Un check-in de hotel a las 05:15 antes de una salida a las 08:15 no tiene sentido. Por eso `CHECK-IN` **no** está en la lista de etiquetas que no son report: solo la filtra el fin de servicio (un "Check-in 15:00" tras llegar a las 12:50 es el del hotel y no alarga el servicio). El comportamiento del ciclo 14 ("Check-in 06:45" antes del vuelo es el report) se mantiene y se extiende al check-in detrás del vuelo. El resto de etiquetas del caso 5 (Bus, Hotel, Pickup, Transfer, Shuttle, Gate, E-Gate) sí se filtran como report.

### 26.3 Cómo se arregló (app.js, sin tocar la interfaz)

- **Fechas:** el formato ISO acepta ahora el punto como separador (`2026.12.13`) y la fecha con mes en letras acepta la coma tras el día y tras el mes (`13, Dec 2026`, `13 Dec, 2026`). En ambos casos el año viene del texto: comprobado con un contexto de otro año (2025) para que no se herede en silencio.
- **Report de la segunda fila:** `repFromRowAfterDate` — si el segmento de un vuelo posterior al primero trae una fecha, el report se busca solo en el texto **después de esa última fecha**. Sin fecha en el segmento (turnaround en una sola fila), no cambia nada: el segundo vuelo empieza en la salida y no se inventa report.
- **Filtro de etiquetas compartido** (`NON_DUTY_LABEL_RE` + `timeHasNonDutyLabel`, usado en `dutyEndFromSegment`, `repFromBeforeFlight` y el report detrás del vuelo): una etiqueta vale para la hora que tiene justo detrás — se mira el texto desde la hora anterior del mismo segmento, así "Duration 07:35 13:20" no borra el 13:20, que es el fin de servicio — y, por si el nombre es largo ("Hotel Melia Sky Barcelona 15:00"), también 48 caracteres hacia atrás en busca de una etiqueta de lugar/transporte. La lista cubre duraciones (TIME AWAY, BLOCK HOURS/TIME, DURATION, FLIGHT TIME y sus versiones en español) y lugar/transporte (BUS, HOTEL, ACCOMMODATION, ALOJAMIENTO, MOTEL, HOSTEL, PICKUP, TRANSFER, SHUTTLE, E-GATE, GATE). `dutyEndFromSegment` añade por separado el filtro de check-in tras la llegada.
- **Dos horas peladas tras el vuelo:** se quita de la lista la hora del fin de servicio (si ya se determinó) y la de la duración; si queda exactamente una hora 30 min–4 h antes de la salida, es el report. Cubre "06:45 13:20" en línea o en líneas, con bus detrás, y el caso etiquetado ("Report 06:45 Duty End 13:20 Bus 15:00"). Dos horas sin fin de servicio válido ("06:45 20:00") no inventan report: el evento empieza en la salida.

### 26.4 Decisiones documentadas (lo que NO se cambia)

- Un **"+1" contradictorio en una llegada del mismo día** ("12:50 +1" con salida 08:15 y llegada 12:50) descarta el vuelo entero con aviso, no se inventa la fecha de llegada.
- Un **"Check-in 13:20" tras la llegada** no se toma como fin de servicio aunque coincida con el fin real: falla seguro (el evento termina en la llegada) antes que alargar el servicio con una hora de hotel.
- La sonda describía el SBY que cruza la medianoche como "18:00Z→02:00Z", pero el parser lo interpreta en hora local de Dubái (14:00Z→22:00Z), que es lo correcto para un standby en base. El error era de la expectativa de la sonda, no del parser; la prueba fija usa 14:00Z→22:00Z.

### 26.5 Pruebas nuevas

- `test-rostercal-ciclo18.mjs` (67 comprobaciones): fechas con coma e ISO con puntos (con el año verificado contra un contexto de otro año), report de la segunda fila (con y sin report en la segunda fila; turnaround en una fila), todas las etiquetas que no son report ni fin de servicio (Time Away, Block Hours, Duration, Bus/Hotel/Pickup/Transfer/Shuttle/Gate, hotel largo, Accommodation, check-in tras la llegada y antes del vuelo), dos horas peladas tras el vuelo (en línea, en líneas, con bus, etiquetadas, controles de una sola hora, dos horas sin fin válido), pines de la sonda que ya pasaban (SBY cruzando medianoche, vuelo nocturno, tramo cancelado + segundo tramo que vuela, DELAYED, Layover 25:05, AJA1 solo con rango, SBY sin horas, OFF, hotel sin hora, eGate, "06:45 Report", "13:20 Duty End", Block Hours, "01:00+1", "(next day)", "+1" contradictorio), diciembre 2026 y .ics v3.17.
- `test-rostercal-ciclo18-ui.mjs` (46 comprobaciones): pegar "13 Dec, 2026" y "2026.12.13", dos filas del mismo día (3 de 3 eventos, EK186 en su report 13:25 UTC), Time Away/Bus/hotel largo/Accommodation/Check-in detrás del vuelo, dos horas peladas, "+1" contradictorio (0 de 0 eventos + aviso de 1 tramo sin interpretar), pista de formatos, versión v3.17, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- La sonda del ciclo 18 (46 casos, `/tmp/sonda-ciclo18.mjs`, efímera) quedó en 46/46 tras los arreglos con la reevaluación del check-in documentada en §26.2; los casos que ya pasaban se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.
- Total acumulado: **1362 comprobaciones (1249 + 113), 0 fallos.** Las 34 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.16 a v3.17 (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.17 (PRODID v3.17, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los formatos `13 Dec, 2026` y `2026.12.13`.

### 26.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 18** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.17**, pruebas **1362**, aeropuertos **230**, códigos **108**, y se añaden `test-rostercal-ciclo18.mjs` y `test-rostercal-ciclo18-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.17.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 27. Ciclo 19 (misma noche) — v3.18: fecha año-mes-día con mes en letras, "Departs at", "to BCN", horas antes que aeropuertos e ISO con hora pegada

La v3.17 tampoco se dio por terminada. Se probó el parser con una sonda de 45 + 20 formatos plausibles (correos de confirmación, exportaciones, extracciones de PDF con columnas reordenadas) y se cazaron **5 fallos reales** (todos reproducidos antes de arreglarlos), además de dos controles de seguridad de los propios arreglos.

### 27.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"2026-Dec-13" (año primero con mes en letras) rechazaba el roster entero**: 0 eventos, "no dates". El formato ISO numérico (`2026-12-13`) se leía, pero con el mes en letras no había patrón.
2. **"Departs at 08:15" / "Arrives at 12:50" perdían el vuelo entero**: la etiqueta con "at" entre medias no se quitaba y el regex de vuelos exigía aeropuerto y hora juntos.
3. **"EK185 DXB 08:15 to BCN 12:50" perdía el vuelo entero**: el "to" en lenguaje natural entre la hora de salida y el destino rompía el regex y el día quedaba como "parece un vuelo".
4. **"08:15 DXB - 12:50 BCN EK185" (horas antes que aeropuertos, columnas reordenadas) perdía el vuelo entero** y el día quedaba como "parece un vuelo".
5. **"2026-12-13T08:15 EK185 DXB BCN 12:50" (fecha ISO con hora pegada) perdía el vuelo entero**: la hora de salida venía antes del número de vuelo y el vuelo no traía hora tras el origen.

### 27.2 Controles de seguridad de los arreglos (que no se coman casos buenos)

- **Sin guion, "06:45 DXB 08:15 BCN EK185" NO se lee como salida 06:45.** Esa forma sería el report (06:45) + la salida (08:15), y la primera hora se leería mal como salida. El arreglo de horas-antes-que-aeropuertos exige el guion entre el origen y la hora de llegada: sin él, el día queda como "parece un vuelo" (con aviso y sin importar nada), que es lo seguro.
- **"2026-12-13 06:45 EK185 DXB 08:15 BCN 12:50" sigue empezando en el report (02:45Z).** La reescritura ISO solo vale cuando tras el origen viene el destino (no otra hora): si tras el origen viene una hora, es el report y el vuelo normal ya lo lee. Probado.
- **La segunda vuelta de la sonda (20 casos) no encontró ningún fallo nuevo**: 19/20 pasaron y el único "fallo" era una expectativa mía mal puesta (el layover termina en la salida —14:30Z— cuando el siguiente vuelo no trae report; con report conocido termina en el report, como ya estaba probado). Se corrigió la expectativa, no el código.

### 27.3 Cómo se arregló (app.js, sin tocar la lógica de la interfaz)

- **Fechas:** patrón nuevo en `findDateMarkers` (año de 4 cifras + mes en letras + día): `2026-Dec-13`, `2026/Dec/13`, `2026.Dec.13`, `2026 December 13`. El solape con el patrón mes-primero ("Dec 13" sin año dentro de la misma fecha) lo resuelve el filtro de solapes que ya existía.
- **"Departs at":** el "at" es opcional tras la etiqueta en la limpieza de `normalizeLabelledFlights` (`Departs at`, `Dep. at`, `Arrives at`, `Arr. at`) y en las etiquetas de línea (`Departure at`, `Arrival at`).
- **"to":** el regex principal de vuelos y el de escala intermedia aceptan un "to" opcional entre la hora de salida y el aeropuerto de destino.
- **Horas antes que aeropuertos:** reescritura en `normalizeLabelledFlights` (`08:15 DXB - 12:50 BCN EK185` → `EK185 DXB 08:15 BCN 12:50`), solo con los dos aeropuertos en la tabla y las dos horas válidas.
- **ISO con hora:** reescritura en `normalizeLabelledFlights` (`2026-12-13T08:15 EK185 DXB BCN 12:50` → `2026-12-13 EK185 DXB 08:15 BCN 12:50`); vale con `T`, `t` minúscula, segundos y espacio. Solo cuando tras el origen viene el destino (ver §27.2).

### 27.4 Decisiones documentadas (lo que NO se cambia)

- **RST, LOA y GND siguen sin interpretarse a propósito.** No hay base verificada de qué son en el roster de Emirates (RST podría ser descanso, LOA un permiso, GND un duty de tierra) y un código mal interpretado es peor que un aviso: el día queda como no interpretado y la usuaria lo revisa en el roster oficial. Igual que MAT, PAT, HOL, SAB y OF en ciclos anteriores.
- **AJA1 sin horas sigue sin inventar horas** (no interpretado, con el motivo). **Un vuelo sin fecha sigue rechazándose** con "no dates". **"Layover 25h05" solo es una duración** y no crea un evento de layover por sí sola: los layovers salen de dos vuelos consecutivos.

### 27.5 Pruebas nuevas

- `test-rostercal-ciclo19.mjs` (72 comprobaciones): fecha año-mes-día con mes en letras (con el año verificado contra un contexto de otro año), "Departs at" / "Dep. at" / forma par, "to" (con y sin EK, con Duty End, en mayúsculas, en la segunda pata, en escala intermedia), horas antes que aeropuertos (con guion y el control sin guion), ISO con T/t/segundos/espacio (y el control ISO + report), pines de la sonda que ya pasaban (horas sin dos puntos, de una cifra, avión tras la llegada, report entre paréntesis, duración entre paréntesis, "(+1)", "next day", Duty End antes que Report, "Flight EK185", Dep/Arr cortos, rangos XX y SBY, mes completo + año 2 cifras, eGate, SICK, AL, duración sola, fin de servicio en orden inverso, línea de hotel al día siguiente, horas con punto, Duty End y Report en líneas separadas, segunda pata sin EK, tres horas mezcladas, CRLF, avión entre paréntesis, flecha, Duty End tras llegada 01:00, report pelado, Layover 25h05 entre vuelos), decisiones documentadas (RST, LOA, GND, AJA1 sin horas, vuelo sin fecha, Layover 25h05 solo), diciembre 2026 y .ics v3.18.
- `test-rostercal-ciclo19-ui.mjs` (45 comprobaciones): pegar "2026-Dec-13", "Departs at", "to BCN", "08:15 DXB - 12:50 BCN EK185" y "2026-12-13T08:15" por la interfaz, control sin guion (0 eventos + aviso), diciembre 2026 completo por la interfaz (24 de 24 eventos, 4 tramos sin interpretar), pista de formatos, versión v3.18, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- La sonda del ciclo 19 (45 + 20 casos, `/tmp/sonda-ciclo19.mjs` y `/tmp/sonda-ciclo19b.mjs`, efímeras) quedó en 65/65 tras los arreglos (con la expectativa del layover corregida, ver §27.2); los casos que ya pasaban se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.
- Total acumulado: **1479 comprobaciones (1362 + 117), 0 fallos.** Las 36 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.17 a v3.18 (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.18 (PRODID v3.18, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los formatos `2026-Dec-13`, `2026-12-13T08:15`, `Departs at` y `to BCN`.
- El README se actualizó a v3.18 (título, lista de pruebas con las suites del ciclo 19, total 1479, códigos 108 — la tabla decía 107 por un descuido de ciclos anteriores).

### 27.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 19** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.18**, pruebas **1479**, aeropuertos **230**, códigos **108**, y se añaden `test-rostercal-ciclo19.mjs` y `test-rostercal-ciclo19-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.18.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 28. Ciclo 20 (misma noche) — v3.19: STD/STA, "Check-in closes", Reserve, ida y vuelta en una línea, número al final, rangos con el mes una sola vez

La v3.18 tampoco se dio por terminada. Se probó el parser con una sonda de 51 + 25 formatos plausibles (etiquetas de aviación, resúmenes de la app y del correo, cabeceras de viaje, rangos cortos) y se cazaron **10 fallos reales** (todos reproducidos antes de arreglarlos), además de dos bugs que aparecieron al propio arreglo y de dos controles de seguridad que ya existían.

### 28.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"DXB STD 08:15 BCN STA 12:50" (y ETD/ETA) perdía el vuelo entero**: las etiquetas de aviación entre el aeropuerto y la hora no se aceptaban ni en la forma en línea ni en la forma par (`STD 13 Dec 2026, 08:15`).
2. **"Check-in closes 07:15" se leía como report**: el evento empezaba 03:15Z en vez de 04:15Z. El cierre del check-in es una hora límite, no la hora de presentarse. Igual con "Boarding 07:35", "Embarque" y "Gate closes" (en la misma línea y en la siguiente).
3. **"Reserve 08:00-16:00" quedaba como no interpretado**: faltaba el código de reserva en la tabla. Se añade `RESERVE` como standby (mismo duty que SBY/RSV/STBY); la tabla pasa de 108 a 109 códigos.
4. **"EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00" solo leía la ida**: la forma abreviada de ida y vuelta en una línea no se expandía. Tampoco dos vuelos en una línea (`EK185 ... EK186 ...`).
5. **"DXB 08:15 BCN 12:50 EK185" (número de vuelo al final, sin guiones) perdía el vuelo entero**.
6. **"EK185 operated by Emirates DXB 08:15 BCN 12:50" perdía el vuelo entero**: el "operated by" entre el número y la ruta rompía el regex.
7. **"13 Dec 2026 08:15 EK185 DXB BCN 12:50" (fecha con mes en letras + hora pegada) perdía el vuelo entero**.
8. **"Trip 6185 DXB-BCN 13-14 Dec 2026 EK185..." fechaba el vuelo el 14 en vez del 13**: el rango con el mes una sola vez solo marcaba el segundo día.
9. **"13-14 Dec LV" solo dejaba libre el 14 (el 13 se perdía)**: el rango corto con el mes una sola vez no se expandía. Igual con "06-11 Dec 26 SBY 08:00-16:00" (6 días standby) y "28-02 Jan 27 LV" (6 días cruzando el año).
10. **"01-31 Dec 2026" solo listaba el 31 dic como "sin asignación"**: una cabecera de mes sin contenido creaba un día fantasma. El regex de encabezado de rango exigía el mes en los dos extremos, así que este formato (mes una sola vez) se le escapaba.

### 28.2 Bugs cazados AL ARREGLAR (no por la sonda)

- **La reescritura del número al final se comía la ruta de la primera pata** en "DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00": el EK185 desaparecía. Se añadió un lookahead que exige que tras el número no venga otro aeropuerto + hora.
- **Con el lookahead, el número se truncaba a "EK18"**: el regex retrocedía para que el lookahead casara. Se añadió `(?![0-9A-Z])` tras el número de vuelo. Los dos casos se cubren con pruebas (dos vuelos en una línea con números completos EK185/EK186).
- **El año se quedaba en "20" de "2026"** al quitar los marcadores del encabezado "01-31 Dec 2026": la alternancia `(\d{2}|\d{4})` probaba 2 cifras primero y la cola "26" parecía contenido, así que no se quitaba nada. El año va como `\d{4}|\d{2}` en ese orden (los otros regex de rangos ya lo resolvían con un lookahead).

### 28.3 Controles de seguridad de los arreglos (que no se coman casos buenos)

- **"Check-in 06:45" / "Check-in 05:15" detrás del vuelo SIGUEN siendo el report** (02:45Z / 01:15Z): solo "Check-in closes/close/cierra", "Boarding"/"Embarque" y "Gate closes" se excluyen. Probado con pines.
- **Sin guion, "06:45 DXB 08:15 BCN EK185" NO se lee como salida 06:45**: esa forma sería el report + la salida y la primera hora se leería mal. La reescritura del número al final exige guion en la ruta o el número al final con horas pegadas a sus aeropuertos; sin él, el día queda como "parece un vuelo".
- **"13 Dec 2026 06:45 EK185 DXB 08:15 BCN 12:50" sigue empezando en el report (02:45Z)**: la reescritura de fecha + hora solo vale cuando tras el origen viene el destino.
- **El encabezado de rango solo quita marcadores si el rango es de más de 7 días y no trae contenido en la línea**: un rango corto ("13-14 Dec 2026") ya lo cubre el marcador de su primer día, y quitarlo dejaría huérfano el vuelo de una cabecera de viaje ("Trip 6185 DXB-BCN 13-14 Dec 2026\nEK185..."). Probado con los dos casos.
- **La segunda vuelta de la sonda (25 casos) no encontró ningún fallo nuevo**: 24/25 pasaron y el único "fallo" era una expectativa mía mal puesta (un vuelo en la línea siguiente sin fecha propia cae en el día del bloque —13 dic, salida 14:30Z—; la fecha del día siguiente no se inventa). Se corrigió la expectativa, no el código.

### 28.4 Cómo se arregló (app.js y event_codes.js, sin tocar la lógica de la interfaz)

- **STD/STA/ETD/ETA:** las etiquetas se aceptan como salida/llegada tanto en la forma en línea (`normalizeLabelledFlights`) como en la forma par (`DEP_RE`/`ARR_RE`).
- **"Check-in closes" / "Boarding":** añadidos a `NON_DUTY_LABEL_RE` ("Check-in closes/close/cierra", "Boarding"/"Embarque", "Gate closes"): esas horas nunca se toman como report ni como fin de servicio.
- **Reserve:** código nuevo en `event_codes.js` (standby; la tabla queda en 109).
- **Ida y vuelta en una línea:** reescritura `EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00` → dos vuelos, y la reescritura del número al final ahora deja pasar la segunda pata (lookahead + `(?![0-9A-Z])`).
- **Número al final:** reescritura `DXB 08:15 BCN 12:50 EK185` → `EK185 DXB 08:15 BCN 12:50`.
- **"Operated by":** se quita "operated by Emirates" al normalizar.
- **Fecha con mes + hora:** reescritura `13 Dec 2026 08:15 EK185 DXB BCN 12:50` → `13 Dec 2026 EK185 DXB 08:15 BCN 12:50` (solo si tras el origen viene el destino).
- **Rangos con el mes una sola vez:** patrón F nuevo en `findDateMarkers` (`13-14 Dec 2026` → marcador del día 13 que cubre el rango; solo rangos de 1–7 días) y expansión en `splitDayBlocks` (`13-14 Dec LV` → 2 días, `06-11 Dec 26 SBY` → 6 días, `28-02 Jan 27 LV` → 6 días cruzando el año). El encabezado de rango con el mes una sola vez y más de 7 días (`01-31 Dec 2026`) quita sus marcadores (ver §28.2 por el orden `\d{4}|\d{2}`).

### 28.5 Decisiones documentadas (lo que NO se cambia)

- **La ruta por nombre de ciudad NO se inventa (decisión de los ciclos 10/12/14, que se mantiene).** El primer intento de este ciclo fue un mapa de ciudad → IATA (174 entradas, nombres en inglés y español), pero rompía 4 suites: el aviso de destino "Barcelona" (ciclo 10), el correo natural por ciudad (ciclo 12), "Sat 13 Dec 2026 EK185 Departs Dubai..." (ciclo 14) y el hotel con horas, que pasaba a marcarse como vuelo (ciclo 15). Y la ambigüedad es real para Emirates: Londres es LHR y STN, Nueva York JFK y EWR, Tokio HND y NRT — un aeropuerto equivocado en el título podría mandar a la tripulación al aeropuerto que no es. El mapa se quitó entero y los pines volvieron a verde. "Dubai to Barcelona, 08:15–12:50" da 0 eventos + aviso "parece un vuelo", como antes.
- **RST, LOA, GND, MAT, PAT, HOL, SAB y OF siguen sin interpretarse a propósito.** AJA1 sin horas sigue sin inventar horas; un vuelo sin fecha sigue rechazándose con "no dates"; "Layover 25h05" solo no crea un evento de layover por sí sola.

### 28.6 Pruebas nuevas

- `test-rostercal-ciclo20.mjs` (60 comprobaciones): STD/STA/ETD/ETA (en línea, con Report y en forma par), "Check-in closes"/"Boarding"/"Gate closes" en la misma línea y en la siguiente (y los pines de "Check-in" a secas como report), Reserve con y sin horas, "Standby in Dubai", ida y vuelta en una línea (con números completos y con Duty End), número al final y el control sin guion, "operated by", fecha con mes + hora (y el control con report), rangos 13-14 Dec LV / 06-11 Dec 26 SBY / 28-02 Jan 27 LV / cabecera sola / 01-31 Dec 2026 / cabecera de viaje con vuelo en la línea siguiente / encabezado del mes + día con vuelo, pines de la sonda que ya pasaban (prosa con IATA, hotel check-in, Bus, E-Gate, SBY DXB, "Next:"/"Return:" sin fecha, layover con hotel, "(+1 day)", etiquetas con comas, dos patas con Duty End), decisiones documentadas (ruta por ciudad, correo natural, "Departs Dubai", destino "Barcelona", hotel con horas, RST, Layover 25h05 solo), tabla de 109 códigos, diciembre 2026 y .ics v3.19.
- `test-rostercal-ciclo20-ui.mjs` (48 comprobaciones): pegar "STD/STA", "Check-in closes", "Reserve 08:00-16:00", "EK185/186" (2 vuelos + turnaround: 3 de 3 eventos), "DXB 08:15 BCN 12:50 EK185", "13-14 Dec LV" (2 eventos), "01-31 Dec 2026" (0 eventos, sin días sin asignar), diciembre 2026 completo por la interfaz (24 de 24 eventos, 4 tramos sin interpretar), pista de formatos, versión v3.19, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- Las sondas del ciclo 20 (51 + 25 casos, `/tmp/sonda-ciclo20.mjs` y `/tmp/sonda-ciclo20b.mjs`, efímeras) quedaron en 51/51 y 25/25 tras los arreglos (con la expectativa de la vuelta sin fecha corregida, ver §28.3); los casos que ya pasaban se convirtieron en pruebas fijas para que no se rompan en ciclos futuros.
- Total acumulado: **1587 comprobaciones (1479 + 108), 0 fallos.** Las 38 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.18 a v3.19 y los pines de códigos de 108 a 109 en cinco suites (eran pines de la versión anterior, no regresiones). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.19 (PRODID v3.19, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los formatos `STD 08:15`, `Check-in closes`, `Reserve`, `EK185/186`, `13-14 Dec LV` y `Trip 6185 DXB-BCN 13-14 Dec 2026`.
- El README se actualizó a v3.19 (título, lista de pruebas con las suites del ciclo 20, total 1587, códigos 109).

### 28.7 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 20** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.19**, pruebas **1587**, aeropuertos **230**, códigos **109**, y se añaden `test-rostercal-ciclo20.mjs` y `test-rostercal-ciclo20-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.19.
- En cuanto se desbloquee GitHub, la publicación es inmediata con el contenido de `~/workspace/rostercal-mejorado/`.

## 29. Ciclo 21 (misma noche) — v3.20: rango de horas primero, weekday + día pelado, cabecera de mes, SBY sin horas, STD+ETD duplicados y 5 aeropuertos nuevos

La v3.19 tampoco se dio por terminada. Se probó el parser con una sonda de ~50 formatos plausibles (resúmenes de la vista mensual, standby sin horas, etiquetas duplicadas, destinos nuevos) y se cazaron **6 fallos reales** (todos reproducidos antes de arreglarlos), además de tres bugs que aparecieron al propio arreglo y de tres controles de seguridad que ya existían.

### 29.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"13 Dec 2026 08:15-12:50 DXB-BCN EK185" (rango de horas primero) perdía el vuelo entero**: el resumen con el rango antes de la ruta y el número al final no se reescribía, y el día quedaba como "parece un vuelo".
2. **"Sat 13 XX" / "Sat 13 EK185 DXB 08:15 BCN 12:50" (weekday + día pelado, sin mes) rechazaba el texto entero como "sin fechas"**: la vista mensual resume a veces el día como "Sat 13" sin mes.
3. **"December 2026\n13 EK185 DXB 08:15 BCN 12:50\n14 EK186..." (cabecera de mes + filas con solo el día) rechazaba el texto entero como "sin fechas"**: el mes venía solo del campo de la interfaz, así que un roster de enero pegado en diciembre se fechaba en diciembre. Ahora la cabecera del mes (completa, abreviada o en español) manda sobre el mes por defecto; las fechas completas del texto siguen mandando siempre.
4. **"13-Dec-26 SBY" / "SBY DXB" / "Reserve" (standby sin horas) quedaba como no interpretado, aunque el día sí es un standby**: ahora es un día completo de reserva, sin hora de fin inventada, con nota de confirmar las horas en el roster oficial (igual que S17 sin horas desde el ciclo 1).
5. **"DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50" (programada + estimada juntas) perdía el vuelo entero**: el "ETD" se leía como aeropuerto de destino. Ahora la estimada duplicada se quita: si la ETD es posterior a la STD, se convierte en "DELAYED" y salta el aviso de retraso del ciclo 16 (se importan las horas del roster); si es anterior, se borra; la ETA se borra siempre que haya STA (la programada es la del roster). Solo actúa cuando la STD/STA está en la misma línea: un "ETD" a secas sigue resolviéndose como antes (ciclo 20).
6. **Faltaban 5 aeropuertos en la tabla**: DKR (Dakar, `Africa/Dakar`), RAK (Marrakech, `Africa/Casablanca`), ULH (Al Ula, `Asia/Riyadh`), MBA (Mombasa, `Africa/Nairobi`) y OKA (Naha/Okinawa, `Asia/Tokyo`). Verificados por búsqueda web en este ciclo (Emirates etiqueta sus vuelos a Dakar como DKR; RAK aparece en el índice de vuelos de Emirates). La tabla pasa de 230 a 235 destinos. BKI, AGA y OUD se comprobaron y NO se añadieron (destinos Emirates no confirmados).

### 29.2 Bugs cazados AL ARREGLAR (no por la sonda)

- **`push` de `findDateMarkers` rechazaba `mo === null` en silencio**: los patrones nuevos G y H (día pelado) nunca llegaban a marcar nada y el roster entero caía en "sin fechas". Se permite `mo` null (el mes se hereda del contexto en `splitDayBlocks`). Se depuró con un script directo contra `parseRoster` tras comprobar que los regex casaban en aislamiento.
- **El patrón H nació sin la bandera `i`**: "13 Dec 2026" casaba como día pelado ("Dec" no es "DEC" sin `i`) y robaba la fecha al patrón A. Con `i`, "13 Dec" manda el patrón A con su mes explícito.
- **El primer intento del standby sin horas (`meta.category === "standby"`) importaba también SL21 como día completo y rompía los pines de los ciclos 9 y 14**: SL21 es un standby de alta calidad y sus dígitos no son una hora de inicio (a diferencia de S12/S17). El fallback se estrechó a la reserva genérica (`SBY/ASBY/ESBY/HSBY` con o sin dígitos, `RESERVE`, `RSV`, `STBY`, `STANDBY`): SL21, SO21 y las formaciones sin horas (AJA1) siguen sin interpretarse. Los dos pines antiguos que decían que SBY y Reserve sin horas quedaban sin interpretar (ciclos 18 y 20) se actualizaron al nuevo comportamiento deliberado: día completo de reserva.

### 29.3 Controles de seguridad de los arreglos (que no se coman casos buenos)

- **Sin fecha en absoluto** (`"EK185 DXB 08:15 BCN 12:50"`, `"DXB-BCN EK185 08:15-12:50"`) sigue rechazándose con "no dates": el día pelado necesita contexto (cabecera o mes por defecto) y no se inventa una fecha.
- **Sin número de vuelo** (`"13 Dec 2026 08:15 DXB BCN 12:50"`) sigue dando "parece un vuelo", no un vuelo inventado.
- **`"XX/YY"` sigue siendo código desconocido**, visible, sin adivinar.
- **"Next flight EK186..." sin fecha propia** sigue cayendo en el día del bloque (decisión del ciclo 20).
- **La ruta por nombre de ciudad NO se inventa** (decisión de los ciclos 10/12/14/20, que se mantiene).
- **RAK en diciembre es UTC+0** (Marruecos vuelve a +0 en invierno según tzdata/ICU: enero +1, marzo +0, junio +1, diciembre +0), así que "DXB 08:00 → RAK 12:30" es 04:00Z → 12:30Z. Verificado con `zoneinfo` (Python) y `Intl` (Node): los dos coinciden.

### 29.4 Cómo se arregló (app.js y airports.js, sin tocar la lógica de la interfaz)

- **Rango primero:** reescritura en `normalizeLabelledFlights` (`08:15-12:50 DXB-BCN EK185` → `EK185 DXB 08:15 BCN 12:50`), solo si los dos aeropuertos están en la tabla y las dos horas son válidas.
- **Día pelado:** patrones G (weekday + día) y H (día al inicio de línea) nuevos en `findDateMarkers`, con guarda que evita comerse un mes explícito ("Sat 13 Dec" y "13 Dec" mandan el patrón A) y con `push` corregido para aceptar `mo` null.
- **Cabecera de mes:** `splitDayBlocks` detecta una cabecera de mes y año sola en el principio del texto (`December 2026`, `Dec 2026`, `Diciembre 2026`) y la usa como mes/año por defecto; el cambio de mes por bajada de día sigue funcionando (31 dic → 1 ene 2027).
- **SBY/Reserve sin horas:** fallback en `parseRoster` §2 (solo reserva genérica, ver §29.2) a `makeAllDay` con nota de confirmar horas.
- **STD+ETD duplicados:** `dedupEstimatedTimes` nuevo, antes del resto de la normalización, por línea: empareja cada ETD con la STD más cercana de su línea (y cada ETA con la STA más cercana); igual → borra; ETD posterior → borra y añade `DELAYED`; ETD anterior → borra; ETA → borra.
- **Aeropuertos:** 5 entradas nuevas en `airports.js` (orden alfabético).

### 29.5 Pruebas nuevas

- `test-rostercal-ciclo21.mjs` (48 comprobaciones): rango primero (con `:` y con `.`, y el control con aeropuertos desconocidos), weekday + día pelado (XX, vuelo, LV, y el control con mes explícito), día pelado al inicio de línea (vuelo, XX, fecha completa sin duplicar, y el control "13:20" solo), cabecera de mes (completa + 2 vuelos + layover 26:40, XX/LV, abreviada, en español, January 2027 mandando sobre el mes por defecto, cambio de año 31 dic → 1 ene 2027, cabecera + fecha completa sin duplicar), SBY/Reserve sin horas (SBY, SBY DXB, Reserve, RSV, SBY12 sin inventar las 12:00, regresión S17, controles SL21/SL 21/ AJA1 sin interpretar), STD+ETD duplicados (iguales, ETD posterior con aviso DELAYED, ETD anterior, ETA distinta mandando la STA, control ETD/ETA sin STD/STA del ciclo 20), 5 aeropuertos nuevos con su matemática UTC (DKR 05:00Z→15:30Z, RAK 04:00Z→12:30Z, ULH 06:00Z→09:30Z, MBA 05:00Z→10:30Z, OKA 06:00Z→13:30Z) y DSS como control, tabla de 235 aeropuertos y 109 códigos, diciembre 2026 y .ics v3.20.
- `test-rostercal-ciclo21-ui.mjs` (59 comprobaciones): pegar "rango primero", "Sat 13 XX", "Sat 13 EK185", "December 2026 + filas" (3 de 3 eventos), "December 2026 + XX/LV", "SBY", "Reserve", "STD+ETD" (1 evento), "ETD 08:45" (1 evento + aviso DELAYED), "EK797 a DKR", "SL21" (0 eventos, aviso con SL21, Importar desactivado), diciembre 2026 completo por la interfaz (24 de 24 eventos, 4 tramos sin interpretar), pista de formatos, versión v3.20, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- La sonda del ciclo 21 (`/tmp/sonda21b.mjs`, efímera) quedó en verde tras los arreglos: los únicos 0 eventos restantes son los controles documentados (sin fecha, código desconocido, sin número de vuelo).
- Total acumulado: **1694 comprobaciones (1587 + 107), 0 fallos.** Las 40 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.19 a v3.20, los pines de aeropuertos de 230 a 235, y los dos pines de SBY/Reserve sin horas (ciclos 18 y 20) al nuevo comportamiento deliberado. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.20 (PRODID v3.20, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los formatos `08:15-12:50 DXB-BCN EK185`, `STD 08:15 ETD 08:15`, `Sat 13 EK185`, `December 2026` + `13 EK185` y `SBY` sin horas.
- El README se actualizó a v3.20 (título, lista de pruebas con las suites del ciclo 21, total 1694, aeropuertos 235, códigos 109).

### 29.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 21** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.20**, pruebas **1694**, aeropuertos **235**, códigos **109**, y se añaden `test-rostercal-ciclo21.mjs` y `test-rostercal-ciclo21-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.20.

## 30. Ciclo 22 (misma noche) — v3.21: DUTY de tierra, falso positivo DUB por la tilde de "Dubái", FIH y NBJ

La v3.20 tampoco se dio por terminada. Se probó el parser con una sonda de ~30 formatos plausibles (duties de tierra, rutas por nombre de ciudad con tilde, destinos nuevos de 2027, marcadores +1/+2) y se cazaron **3 fallos reales** (todos reproducidos antes de arreglarlos), además de un bug que apareció al propio arreglo y de tres controles de seguridad que ya existían.

### 30.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"13-Dec-26 DUTY" solo o "DUTY 08:00" se tragaba como "sin asignación" en silencio**: la palabra DUTY está en `NON_CODE_WORDS` por la cabecera Print "Duty End", así que un día de duty de tierra no generaba evento ni aviso y podía parecer un día disponible. Y "DUTY 08:00-16:00" quedaba como "código no reconocido" (DUTY no estaba en la tabla de códigos).
2. **"13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50" avisaba "parece un vuelo (aeropuerto DUB...)"**: el `\b` ASCII ve un límite de palabra entre la B y la Á de "DUBÁI" y casa "DUB" (Dublín). Un aviso que inventa un aeropuerto que no es.
3. **Faltaban 2 aeropuertos en la tabla**: FIH (Kinshasa, `Africa/Kinshasa`, UTC+1 todo el año; el servicio de Emirates empieza el 3 feb 2027, verificado en la lista de destinos de Emirates y con tzdata) y NBJ (Luanda, `Africa/Luanda`, UTC+1; aeropuerto nuevo Dr. António Agostinho Neto, el LAD viejo está cerrado). La tabla pasa de 235 a 237 destinos.

### 30.2 Bug cazado AL ARREGLAR (no por la sonda)

- **El primer intento de la guarda "Duty End" se escribió en la función equivocada**: la guarda que salta DUTY cuando el siguiente token es END se aplicó primero en `firstCodeInTail` (donde no existen `tokens` ni `i`), y solo al verificarlo con la sonda se detectó y se revirtió para aplicarla en `findCode`, que es donde se resuelve el código. Lección del ciclo: verificar el sitio exacto de cada edición con la sonda, no solo que el síntoma desaparece.

### 30.3 Controles de seguridad (que los arreglos no se coman casos buenos)

- **La cabecera Print no se lee como duty**: `"Date Type ... Duty End"` + `"01-Jan-27 XX"` sigue dando día libre el 1 de enero, y `"13-Dec-26 Duty End 13:20"` solo no crea ningún evento DUTY. La guarda salta DUTY solo cuando el token siguiente es END, así que el código DUTY real sigue leyéndose.
- **La ruta por nombre de ciudad NO se inventa** (decisión de los ciclos 10/12/14/20, que se mantiene): la ruta "Dubái → Barcelona" sigue quedando como "parece un vuelo" sin aeropuerto inventado; solo cambia que el aviso ya no menciona DUB. Un aeropuerto real de 3 letras (DXB) sí se menciona en el aviso, como antes.
- **PEN y BJL siguen avisando como aeropuerto desconocido**: PEN (Penang) no es destino actual de Emirates (solo KUL en Malasia; el lanzamiento de 2020 quedó suspendido) y BJL (Banjul) no aparece en la lista de destinos. Tampoco se añaden los aeropuertos indios NAG, VTZ, IXB, GAU, DIB, RPR, BBI, AJL, SHL, IMF, LKO, PAT, IXC, JAI ni UDR (Emirates solo vuela a 9 destinos en India). Un aeropuerto que no se sirve no entra en la tabla solo por existir.
- **El marcador +1/+2 ya estaba bien (la sonda se equivocaba, no el parser)**: `"DXB 22:00 JFK 03:00 +1"` sí se importa (14 h, 18:00Z→08:00Z del día siguiente); el `+1` a Barcelona se rechaza bien (serían 32 h) y el `+2` a Sídney también (36 h; la llegada real a Sídney es +1).

### 30.4 Cómo se arregló (event_codes.js, app.js y airports.js, sin tocar la lógica de la interfaz)

- **DUTY:** código nuevo en `event_codes.js` (🏢, duty general, horas en Dubái) y guarda en `findCode` (`app.js`): cuando el token siguiente a DUTY es END, se salta (es la cabecera "Duty End"). Con rango o dos horas sueltas, `makeTimedDuty` genera el evento con horas; sin horas suficientes, el día queda como no interpretado con su aviso (nunca como "sin asignación").
- **Falso DUB:** en `parseRoster` §3, la detección de `airportHere` para el aviso corre ahora sobre el texto sin tildes (`normalize("NFD")` y quitar las marcas combinantes), así que "DUBAI" son 5 letras y no casa con DUB. La detección de aeropuertos reales en el resto del parser no cambia.
- **Aeropuertos:** 2 entradas nuevas en `airports.js` (orden alfabético). FIH verificado en febrero y julio de 2027 (sin DST: 04:00Z→11:30Z en los dos).

### 30.5 Pruebas nuevas

- `test-rostercal-ciclo22.mjs` (35 comprobaciones): DUTY con rango (04:00Z→12:00Z, ubicación Dubái, sin alarma de vuelo), DUTY con dos horas sueltas, "Office Duty", rango de días con DUTY (6 eventos), DUTY solo y DUTY 08:00 (0 eventos, aviso con DUTY, no "sin asignación"), guarda "Duty End" (cabecera + XX día 1 libre, cabecera + LV, "Duty End" solo sin evento), falso DUB (Dubái, Málaga, Londres sin mencionar DUB; control DXB sí mencionado), FIH en febrero y julio, NBJ, controles PEN/BJL, +1 legítimo JFK y +1 imposible BCN, tabla de 237 aeropuertos y 110 códigos, diciembre 2026 y .ics v3.21.
- `test-rostercal-ciclo22-ui.mjs` (46 comprobaciones): pegar "DUTY 08:00-16:00" (1 evento, inicio 04:00 UTC), pegar "DUTY" solo y "DUTY 08:00" (0 eventos, aviso con DUTY, Importar desactivado), pegar "cabecera + XX" (1 evento libre), pegar "Dubái-Barcelona" (0 eventos, aviso sin DUB, "parece un vuelo"), pegar "EK999 a FIH" y "EK999 a NBJ" (1 evento cada uno), diciembre 2026 completo por la interfaz (24 de 24 eventos, 4 tramos sin interpretar), pista de formatos con DUTY, versión v3.21, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- La sonda del ciclo 22 (`/tmp/sonda22*.mjs`, efímera) quedó en verde tras los arreglos: los únicos 0 eventos restantes son los controles documentados (ruta por ciudad sin inventar, aeropuerto desconocido, +1/+2 imposibles, DUTY sin horas).
- Total acumulado: **1775 comprobaciones (1694 + 81), 0 fallos.** Las 42 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.20 a v3.21 y los pines de aeropuertos de 235 a 237 y de códigos de 109 a 110. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.21 (PRODID v3.21, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora el duty de tierra (`DUTY 08:00-16:00`).
- El README se actualizó a v3.21 (título, lista de pruebas con las suites del ciclo 22, total 1775, aeropuertos 237, códigos 110).

### 30.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 22** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.21**, pruebas **1775**, aeropuertos **237**, códigos **110**, y se añaden `test-rostercal-ciclo22.mjs` y `test-rostercal-ciclo22-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.21.

## 31. Ciclo 23 (misma noche) — v3.22: paréntesis tras el código IATA, STD con fecha, RECURRENT, y el año que se comía como número de vuelo

La v3.21 tampoco se dio por terminada. Se probó el parser con una sonda de 28 formatos plausibles (ruta con la ciudad entre paréntesis, STD con fecha, formación recurrente, número de vuelo antes de la fecha, códigos de tierra) y se cazaron **3 fallos reales** (todos reproducidos antes de arreglarlos), además de **3 bugs graves que aparecieron al verificar los arreglos**.

### 31.1 Fallos cazados por la sonda (todos reproducidos antes de arreglarlos)

1. **"13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50" perdía el vuelo entero**: el paréntesis tras el código IATA rompía el regex de vuelo (la forma inversa, "Dubai (DXB)", ya funcionaba). Un pegado con la ciudad entre paréntesis es tan plausible como el otro.
2. **"STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185" perdía el vuelo entero**: la hora de salida tras la fecha, antes que los aeropuertos, con el número al final. El parser no sabía leer ese orden.
3. **"16-Dec-26 RECURRENT 08:00-16:00" quedaba como código no reconocido** aunque REC y TRAINING ya estaban en la tabla. RECURRENT es la forma larga que usa la formación recurrente.

### 31.2 Bugs cazados AL ARREGLAR (no por la sonda)

- **"XXX" se leía como día libre**: el patrón XX de `codeMetaFor` (`/^XX[A-Z0-9]?$/`) casaba el marcador de aeropuerto desconocido de la aviación. "STD 13 Dec 2026, 08:15 XXX YYY 12:50 EK185" creaba un falso "Día libre (XXX)". Endurecido a `/^XX\d$/` (XX1 sigue funcionando; XXC/XXH/XXP/XXR/XXV están en la tabla de códigos).
- **Una STD sola caía como "sin asignación" en silencio**: el safety net `flightLike` solo listaba las etiquetas DEP/ARR, así que "STD 13 Dec 2026, 08:15" no avisaba de nada y podía parecer un día disponible. Ampliado a STD|STA|ETD|ETA|REPORT, y el `hasFlightWords` del lead-text en `splitDayBlocks` con las mismas etiquetas, para que una etiqueta antes del primer marcador de fecha llegue al bloque del día.
- **El año se comía como número de vuelo**: "EK185 13 Dec 2026 DXB 08:15 BCN 12:50" se importaba como **EK2026**. El regex principal, con prefijo EK opcional + número de 1–4 dígitos, casaba el 2026 pelado antes de DXB. Arreglado con la reescritura fecha-primero (que pone el EK185 delante) más una guarda de año pelado: se rechaza un número de 4 dígitos que empiece por 19/20 cuando el match no empieza por "EK". Aplicada en `extractFlights` (main, `reH`, `reMulti`) y en los dos bucles de `findIncompleteFlights`. EK0185 sigue normalizando a EK185.

### 31.3 Controles de seguridad (que los arreglos no se coman casos buenos)

- **RST y GND siguen sin interpretarse por diseño** (sin significado verificado): no se les inventa un evento.
- **Una ruta puesta *después* de las líneas Departure/Arrival no se lee** (en la página Trip real la ruta va primero); el día queda como "parece un vuelo", no se inventa.
- **EK0185 → EK185** (el cero a la izquierda se normaliza, no se crea un vuelo distinto).
- **"13 Dec 2026 DXB 08:15 BCN 12:50" pelado (sin número de vuelo) da 0 eventos, 1 sin interpretar**: sin número no se inventa un vuelo.
- **La STD sin llegada sigue avisando "parece un vuelo"** (no se reescribe sin llegada: al consumirse la etiqueta STD, el día caería como "sin asignación", que es peor).
- **"EK185 13 Dec 2026 DXB 08:15 BCN" (sin llegada) queda como tramo incompleto EK185**, con su número real y el aviso de que falta la hora de llegada, no como EK2026.

### 31.4 Cómo se arregló (event_codes.js y app.js, sin tocar la lógica de la interfaz)

- **RECURRENT:** código nuevo en `event_codes.js` (formación).
- **Paréntesis tras el código:** en `normalizeLabelledFlights` (`app.js`), se quita un paréntesis de ciudad o terminal tras un código IATA conocido (`DXB (Dubai)`, `DXB (Terminal 3)`); un código desconocido con paréntesis no se toca.
- **STD con fecha:** en la misma función, `STD`/`DEP`/`DEPARTURE` + fecha + ruta se reescribe a la forma estándar (con report y STA/ETA cuando vienen).
- **Número antes de la fecha:** `EK<número>` antes de la fecha se reescribe a forma fecha-primero; la llegada es opcional en la reescritura (sin ella el tramo queda incompleto con su número real).
- **XXX:** patrón XX endurecido en `codeMetaFor`.
- **STD sola:** `flightLike` y el lead-text de `splitDayBlocks` ampliados con STD|STA|ETD|ETA|REPORT.
- **Año como vuelo:** guarda de año pelado en `extractFlights` y `findIncompleteFlights`.

### 31.5 Pruebas nuevas

- `test-rostercal-ciclo23.mjs` (39 comprobaciones): paréntesis tras el código (Dubai, Terminal 3, forma inversa, código desconocido no se toca, doble paréntesis), STD con fecha (con y sin report, DEP/DEPARTURE, hora con puntos, STD+STA, STD sola, STD con XXX, ruta con horas antes, RST/GND, STD con destino desconocido), RECURRENT (con rango, sin horas, código, controles REC/RECURRENCE/RECURRENT TRAINING/TRAINING sin horas), EK2026 (EK185 antes de la fecha, EK0185 → EK185, año pelado en `reH` y `reMulti`, EK185 sin llegada incompleto, año 2027, bare sin número 0 eventos), tabla de 237 aeropuertos y 111 códigos, diciembre 2026 y .ics v3.22.
- `test-rostercal-ciclo23-ui.mjs` (47 comprobaciones): pegar los tres formatos arreglados (1 evento cada uno, inicio 04:15/04:00 UTC), pegar "EK185 antes de la fecha" (el .ics es EK185, no EK2026), pegar "STD sola" y "STD con XXX" (0 eventos, aviso "parece un vuelo", Importar desactivado, ningún día libre), diciembre 2026 completo por la interfaz (24 de 24 eventos, 4 tramos sin interpretar), pista de formatos con los formatos nuevos, versión v3.22, archivos sin supabase ni URLs externas, archivos del service worker, IDs de ui.js y manifest.
- La sonda del ciclo 23 (`/tmp/sonda23.mjs`, efímera) quedó en verde tras los arreglos: los únicos 0 eventos restantes son los controles documentados (RST/GND sin interpretar, ruta tras Departure/Arrival, bare sin número, STD sin llegada como "parece un vuelo").
- Total acumulado: **1861 comprobaciones (1775 + 86), 0 fallos.** Las 44 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.21 a v3.22 y los pines de códigos de 110 a 111 (RECURRENT). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.22 (PRODID v3.22, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación). La pista de `index.html` menciona ahora los formatos nuevos (`DXB (Dubai)`, `STD 13 Dec 2026`, `EK185 13 Dec 2026`, `RECURRENT 08:00-16:00`).
- El README se actualizó a v3.22 (título, lista de pruebas con las suites del ciclo 23, total 1861, códigos 111).

### 31.6 Publicación — manifiesto del PR (actualizado, sigue bloqueado)

- **NO reintentado en el ciclo 23** (bloqueo por permiso 403 de la app de GitHub, ver §9.4; la tarea de este ciclo lo prohíbe expresamente). El manifiesto de §11 sigue vigente con estos cambios: versión **v3.22**, pruebas **1861**, aeropuertos **237**, códigos **111**, y se añaden `test-rostercal-ciclo23.mjs` y `test-rostercal-ciclo23-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.22.

## 32. Ciclo 24 (misma noche) — v3.23: restaurado el modo Magic (bookmarklet de magicroster)

### 32.1 El fallo: la reescritura v3 perdió el flujo de 1 toque

La usuaria explicó que su webapp funciona de verdad vía **magicroster**: la landing de https://rostercal.click (repo `adriacp96/magicroster`) tiene el botón "🪄 Magic Roster", un bookmarklet que se guarda en favoritos. Estando en la vista Print/email del roster de Emirates (modal `#PrintRosterDiv-ModalBody`), se pulsa el bookmarklet: copia el texto del roster, abre un iframe a `https://adriacp96.github.io/rostercal/?magic=true` y le envía el texto con `postMessage {type:'ROSTER_DATA', text}`. Verificado en el código del bookmarklet (`/tmp/magicroster-index.html`, línea 350) y en la v2 (`/tmp/rostercal-v2-app.js`, líneas 1173-1300).

La v3.22 no tenía nada de esto: grep de `magic|ROSTER_DATA|postMessage` en `app.js`, `ui.js` e `index.html` daba **0 resultados**. Con la v3.22 el bookmarklet mostraba el iframe vacío y el texto del roster se perdía: el flujo de 1 toque estaba roto. **El PR #1 ya creado en `rostercal-v3` NO debe fusionarse hasta que esto esté arreglado** (aviso de la usuaria al pedir el ciclo).

### 32.2 El protocolo restaurado (exacto de la v2)

- `?magic=true` en la URL activa la vista Magic: fondo transparente (el host ya trae el blur oscuro), vista compacta con estadísticas (vuelos, horas de servicio, layovers, días libres, eventos, destinos, mes).
- Al cargar en el iframe, la app envía `ROSTERCAL_BOOTED` al padre (solo si está embebida: `window.self !== window.top`).
- Al recibir `ROSTER_DATA`, parsea el texto con el parser v3 actual, rellena el cuadro, genera la vista previa con deselección por evento y el .ics, actualiza las estadísticas y envía `ROSTERCAL_MAGIC_READY` (una sola vez, con doble `requestAnimationFrame` como en la v2; sin rAF se avisa directamente). Un `ROSTER_DATA` repetido o vacío se ignora sin re-avisar. Aunque el parseo falle (0 eventos), se avisa igualmente: si no, el padre se queda en el cargador y la usuaria no ve ni el error.
- Escape o clic fuera de la tarjeta envía `ROSTERCAL_CLOSE` al padre (el bookmarklet quita el overlay). El clic dentro de la tarjeta no cierra.
- "Revisar eventos" sale a la vista estándar completa (con fondo sólido, porque si no se vería el roster de detrás) y "← Volver a Magic" vuelve a la vista compacta. "Importar al calendario" usa el mismo flujo de compartir .ics de la vista estándar.
- Sin iframe (`?magic=true` abierto directo): no hay padre al que avisar; la vista se muestra igual y se marca lista directamente, como hacía la v2 con su fondo blur interno. Sin `?magic`, nada cambia: la vista Magic empieza oculta.

### 32.3 Lo que NO se tocó (a propósito)

- El bookmarklet en sí vive en el repo `magicroster`, no en este: no se duplica su código aquí. La tarjeta "Cada mes" de la app ahora apunta a rostercal.click para instalar el marcador Magic; el marcador local "Roster → Calendario" (copiar texto) se mantiene como plan B.
- El parser no necesitó cambios: el texto que manda el bookmarklet es el mismo `test-roster-dic2026.txt` (cabecera "My Roster", rango de fechas, fila de columnas). La sonda del ciclo 24 confirmó que el cromo del modal (Print/Email/Close, "Trip No. 6185", "Trip Detail", cabecera de staff con número) se ignora en silencio y que un doble pegado no duplica eventos (24, no 48).

### 32.4 Pruebas

- `test-rostercal-ciclo24.mjs` (21 comprobaciones): payload exacto del bookmarklet (24 eventos, 6 vuelos completos, EK185 04:15Z→11:50Z, EK186 14:30Z→21:00Z, 4 tramos sin interpretar, 15/20/24 sin evento, layovers LAX y BCN, 3 días sin asignación), cromo del modal, cabecera de staff (el número no es un vuelo), Trip No./Trip Detail, doble pegado, rango de fechas sin día 31 fantasma, diciembre 2026 y .ics v3.23.
- `test-rostercal-ciclo24-ui.mjs` (52 comprobaciones): handshake completo con un padre simulado — BOOTED al cargar (y solo eso), vista Magic visible y estándar oculta, ROSTER_DATA con diciembre 2026 → MAGIC_READY (una sola vez), estadísticas calculadas con parseRoster (6 vuelos, 75h de servicio, 2 layovers, 14 libres, 24 eventos, destino principal LAX / Los Ángeles, "2 destinos · LAX · BCN"), vista previa con 24 filas, .ics con EK185, export Magic activado, ROSTER_DATA repetido/vacío/otro tipo ignorados, Escape → CLOSE (otra tecla no), clic fuera → CLOSE (clic en la tarjeta no), Revisar ↔ Volver (fondo sólido en el iframe), export Magic comparte `Emirates-Roster-2026-12.ics` por Web Share; standalone sin BOOTED ni CLOSE y con la vista lista; modo normal sin rastro de Magic; versión v3.23, vista Magic en el HTML, mención a rostercal.click, ui.js sin supabase ni URLs externas.
- Total acumulado: **1934 comprobaciones (1861 + 73), 0 fallos.** Las 46 suites en verde tras los cambios.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.22 a v3.23 (aserciones y etiquetas; los comentarios históricos de cada ciclo conservan su versión). Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas.**
- El `.ics` de ejemplo se regeneró con la v3.23 (PRODID v3.23, 24 eventos, CRLF, máx. 75 octetos por línea): idéntico al anterior salvo PRODID y DTSTAMP (la hora de generación).

### 32.5 Publicación — manifiesto del PR (actualizado; GitHub ya NO está bloqueado)

- GitHub **ya no está bloqueado**: la app tiene escritura y la usuaria publicó hoy (rama `rostercal-v3` creada, PR #1 abierto). El arreglo de este ciclo se sube a la **misma rama `rostercal-v3`** con push-files (manifiesto en `~/workspace/rostercal-v3-paths.txt`, registro de sync en `~/workspace/rostercal-mejorado.muse-github-snapshot-sync.json`), para que el PR #1 lo incluya. **NO se fusiona el PR**: la fusión la hace la usuaria desde GitHub.
- Manifiesto de §11 actualizado con estos cambios: versión **v3.23**, pruebas **1934**, aeropuertos **237**, códigos **111**, y se añaden `test-rostercal-ciclo24.mjs` y `test-rostercal-ciclo24-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.23.
- Pendiente de verificar en el teléfono real: el flujo Magic entero en el iPhone (bookmarklet en la vista Print → iframe → importar), que es el flujo que usa la usuaria de verdad.

## 33. Ciclo 25 (misma noche) — v3.24: la vista Magic es la principal, con su diseño de antes

### 33.1 El cambio de prioridad de la usuaria

La usuaria corrigió el rumbo: lo único que debería verse **siempre** es la web que se abre al apretar el bookmark (la vista Magic), porque la otra — la vista estándar de pegar el roster — la tenía como web de pruebas y se quedó como cara de la app por accidente. Y le gustaba su diseño de **antes** cuando se abría después de apretar el bookmark. Todo lo demás del ciclo (más formatos de pegado) pasó a segundo plano, pero se terminó igual.

### 33.2 La vista Magic como única vista principal

- `index.html`: guard anti-flash en `<head>` ahora **incondicional** — siempre añade `is-magic-mode` + `magic-transparent` y oculta header/footer/vista estándar, y muestra `#magic-mode-view`. `<main id="standard-ui-view" hidden>` y `<div id="magic-bg-blur" hidden>` tras `<body>`. La sección Magic vieja (`#magic-view`, `.magic-card`) se sustituye por `#magic-mode-view` con el diseño de la v2.
- `ui.js`: la vista Magic se muestra **siempre** al abrir la app, con o sin `?magic=true`. El parámetro solo sigue mandando en el protocolo del bookmarklet (`ROSTERCAL_BOOTED` solo si está embebida y con el parámetro). `#magic-bg-blur` visible solo en apertura directa; `#magic-howto` visible solo en apertura directa sin datos y oculto al llegar datos; `updateMagicStats` con layovers y turnarounds separados (`#stat-turnarounds` nuevo) y subtítulo para 0 eventos; `enterMagicReview`/`exitMagicReview` con los IDs nuevos y el blur; el botón de exportar lleva `disabled` en el HTML hasta que hay datos; `importICS` devuelve booleano para el feedback.
- El protocolo **no se toca**: `ROSTERCAL_BOOTED` / `ROSTER_DATA` / `ROSTERCAL_MAGIC_READY` / `ROSTERCAL_CLOSE`, `?magic=true`. Al abrir directamente sin datos, la vista Magic explica el flujo real (ir a rostercal.click, instalar el marcador, abrir el roster y pulsarlo), no el pegado como si fuera el producto.

### 33.3 El diseño antiguo restaurado (v2, commit 8e33b2b7)

Recuperados `index.html` y `styles.css` de la v2 (`/tmp/rostercal-v2-index.html`, `/tmp/rostercal-v2-styles.css`) y su `app.js` (`/tmp/rostercal-v2-app.js`, ya en disco). De ahí se portó a CSS plano (la v2 usaba Tailwind por CDN y aquí no hay CDN): tarjeta de cristal oscura (`.magic-sheet`, blur 28px, saturación 180%, reveal escalonado con `--stagger-delay`), instrumento de aviación SVG animado (arco de vuelo, estela con `contrailGlide`, avión con `animateMotion`, anillos de radar con `waypointRipple`, beacon con `beaconPulse`, barrido con `cockpitScan`, strobe con `strobeBlink`), barra de waypoints DXB/Dubai Base → destino, título "Roster Ready", bento de 6 estadísticas (Vuelos, Horas, Layovers, Turns, Libres, Eventos), botón primario de exportar con icono SVG y etiqueta, botón "Revisar eventos →", etiqueta "🔒 100% en tu teléfono", breakpoints de paisaje/plegable, `prefers-reduced-motion` y `prefers-reduced-transparency`. Adaptado al motor v3 sin perder su aspecto: estadísticas separadas layovers/turnarounds, feedback de exportar estilo v2 (`is-exported`, etiqueta "¡Exportado al calendario!", icono check, revierte a los 2400 ms).

### 33.4 Dos fallos que dejaban a la usuaria atascada (cazados en este ciclo)

- **Tarjeta invisible sin datos:** en modo embebido sin `ROSTER_DATA`, la tarjeta quedaba en opacidad 0 porque `magic-ready` nunca se añadía; el plan B manual quedaría invisible. Ahora un temporizador de 2 s (`MAGIC_READY_FALLBACK_MS`) añade la clase visual si no llegó `MAGIC_READY` (solo visual, sin enviar el mensaje). Sin esto, el fallback del bookmarklet (mostrar el iframe a los 1,8 s) revelaba una tarjeta invisible y la usuaria no podía hacer nada.
- **Botón de exportar activo sin datos:** el botón no llevaba `disabled` inicial; ahora lo lleva en el HTML y `updateMagicStats` lo activa solo con eventos.

### 33.5 Más formatos de pegado (la primera parte del ciclo, ya en verde)

Sondas de 49 + 12 casos; los fallos se reprodujeron antes de arreglarlos:

1. **Caracteres invisibles** (zero-width space U+200B, U+200C/U+200D, BOM U+FEFF, word joiner U+2060) entre la fecha y el vuelo perdían el vuelo entero: ahora se borran al inicio de la limpieza en `parseRoster`.
2. **Ruta con guion + etiquetas Dep/Arr** (`EK185 DXB-BCN Dep 08:15 Arr 12:50`) perdía el vuelo: nueva reescritura en `normalizeLabelledFlights`, antes del strip de etiquetas (también `Dep.`/`Arr.` con punto y `Departs at`/`Arrives at`).
3. **Frase en prosa** (`Flight EK185 from DXB to BCN departs 08:15 arrives 12:50 on 13 Dec 2026`): nueva reescritura from/to + departs/arrives (también sin `from` y con fecha al final sin `on`).
4. **Etiquetas con destino al final** (`EK185 DXB Dep 08:15 Arr 12:50 BCN`): nueva reescritura.
5. **Hora del autobús detrás del vuelo** (`15:00 Bus to hotel` alargaba el evento 2 h 10 min): `timeHasNonDutyLabel` ahora también mira la etiqueta DESPUÉS de la hora, solo para transporte/puerta (BUS, SHUTTLE, TRANSFER, PICK-UP, E-GATE, GATE, BOARDING, EMBARQUE); no descalifica si tras la etiqueta viene otra hora (`13:20 Bus 15:00` sigue siendo fin de servicio 13:20, caso del ciclo 17), ni "Hotel" ni "Duty End" detrás de su hora. Los 3 puntos de llamada pasan el fin de la hora.
6. **Plan B manual en Magic**: enlace discreto "¿No llegó el roster? Pégalo a mano" dentro de la tarjeta Magic + cuadro oculto con textarea y botón "Generar eventos", que usa el mismo camino que `ROSTER_DATA` (parseo + estadísticas + `MAGIC_READY`).
- Controles verificados correctos (no son bugs): `EK 185`, `EK-185`, `EK185A` se leen bien (campo `flightNum`); dos vuelos en una línea dan 3 eventos (vuelo + turnaround + vuelo); DO/REST/AL/SL ya se leían; CRLF, CR solo, NBSP, guiones Unicode, tabs, CSV, pipes, `(Day 1 of 2)`, líneas de Duration/Duty End/Report/E-Gate/Aircraft/Seat/Layover/Hotel tras el vuelo ya funcionaban.
- El check de "URLs externas" de las 22 suites antiguas se actualizó para permitir el enlace a `rostercal.click` (un `<a href>` al dominio de la propia usuaria, no una carga de recurso): el regex pasa de `(?!www\.w3\.org)` a `(?!www\.w3\.org|rostercal\.click)`. Sin esto, el bloque de cómo funciona (que enlaza a rostercal.click, como pidió la usuaria) rompía esas suites. Sigue prohibido cualquier otro `http(s)://` en `index.html`, `app.js`, `ui.js`, `styles.css` y `sw.js` (el único `http://www.w3.org` es el namespace del SVG, que no se descarga).

### 33.6 Pruebas

- `test-rostercal-ciclo25.mjs` (83 comprobaciones): zero-width/BOM/word joiner, las 3 reescrituras Dep/Arr, frase from/to, destino al final, bus tras la hora (y los controles del ciclo 17: `13:20 Bus 15:00`, hotel, check-in), controles `+1` imposible (se rechaza con aviso) y EK185A/EK-185/EK 185, dos vuelos en una línea (3 eventos), pines de la sonda (ordinales, 13/12/26, 13-Dec-2026, segundos, hora pelada, 08.15, 8:15am, flecha, guion largo, ruta con rango, líneas tras el vuelo, XX/LV con paréntesis, AJA1, DO/REST/AL/SL, SBY, CSV, pipes, CRLF, CR solo, NBSP, guiones Unicode, tabs, avión entre paréntesis), diciembre 2026 (24 eventos, 6 vuelos, EK185 salida 04:15Z/llegada 11:50Z con evento report 02:45Z → fin servicio 12:20Z, EK186 14:30Z/21:00Z con evento 13:25Z→21:30Z, 4 sin interpretar) y .ics v3.24.
- `test-rostercal-ciclo25-ui.mjs` (75 comprobaciones): apertura directa sin `?magic` (Magic visible, estándar oculta, cómo funciona y blur visibles, export desactivado), plan B manual (caja, vacío con aviso, pegado con 24 eventos y estadísticas 6 vuelos / 75h / layovers y turnarounds aparte / libres / 24 eventos / LAX), feedback de exportar (comparte `Emirates-Roster-2026-12.ics`, etiqueta "¡Exportado al calendario!", verde + check, revierte a los 2,4 s), revisar/volver desde la apertura directa (blur y cómo funciona), embebido `?magic=true` (BOOTED, READY, Escape/clic fuera → CLOSE, fondo sólido en revisar), embebido SIN datos (a los 2 s la tarjeta se muestra igual sin avisar READY; el pegado manual avisa READY una vez y parsea), y el diseño v2 en HTML/CSS (sheet, instrumento, keyframes, bento de 6, sin `#magic-view` ni `.magic-card` ni `#magic-status`).
- `test-rostercal-ciclo24-ui.mjs` actualizada (58 comprobaciones, antes 52): IDs renombrados a `magic-mode-view`, estadísticas separadas layovers/turnarounds, origen DXB/Dubai Base en el HTML, cómo funciona y blur ocultos en embebido, y la fase 3 reescrita: la apertura directa sin `?magic` muestra la vista Magic (antes "modo normal" sin rastro de Magic).
- Total acumulado: **2058 comprobaciones, 0 fallos.** Las 47 suites en verde tras los cambios. Nota de recuento: las suites anteriores a este ciclo miden **1900**, no 1934 como se documentó en la v3.23 — los conteos por suite se habían quedado desactualizados en varios ciclos (p. ej. ciclo21-ui mide 55, no 59). El total nuevo es el medido de nuevo, suite por suite, no la suma de cifras viejas.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.23 a v3.24. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas salvo el enlace a rostercal.click y el namespace SVG.**
- El `.ics` de ejemplo se regeneró con la v3.24 (PRODID v3.24, 24 eventos, CRLF, máx. 75 octetos por línea).

### 33.7 Publicación — PR #2 (main ya lleva la v3.23 fusionada)

- El PR #1 se fusionó el 2026-12-13 alrededor de las 06:16 (hora de Dubái) por orden de la usuaria ("Hazlo", merge commit `d51285f6`, `rostercal-v3` → `main`). Verificación en vivo: `adriacp96.github.io/rostercal/` sirve la v3.23 y `dashboard.html` devuelve 404.
- La v3.24 va en una **rama nueva `rostercal-v3.24` desde `main`** (verificado en `d51285f6`), con push-files (manifiesto en `~/workspace/rostercal-v3.24-paths.txt`, registro de sync en `~/workspace/rostercal-mejorado.muse-github-snapshot-sync.json`), y se crea el **PR #2** contra `main` con la descripción actualizada. **NO se fusiona**: la fusión la hace la usuaria desde GitHub.
- Manifiesto de §11 actualizado con estos cambios: versión **v3.24**, pruebas **2058**, aeropuertos **237**, códigos **111**, y se añaden `test-rostercal-ciclo25.mjs` y `test-rostercal-ciclo25-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.24.
- Pendiente de verificar en el teléfono real: el flujo Magic entero en el iPhone (bookmarklet en la vista Print → iframe → importar) con el diseño restaurado, que es el flujo que usa la usuaria de verdad; y sigue pendiente revocar la clave de Supabase de la v2.

## 34. Ciclo 26 — v3.25: rango Duty, etiquetas de transporte/hotel, OPO y `?roster=` (2026-12-13)

Sondas de 50 + 44 + 30 casos contra la v3.24 (archivos en `/tmp`, que se limpia entre turnos; la sonda se recreó como `/tmp/sonda26d.mjs` para re-verificar). Los 8 fallos reales, reproducidos antes de arreglarlos:

### 34.1 Los 8 arreglos

1. **Rango `Duty HH:MM–HH:MM` ignorado** (antes del vuelo, tras el vuelo, en la misma línea, con `:` o guion largo): report y fin de servicio se perdían en silencio y el evento quedaba de salida a llegada. Nuevo `DUTY_RANGE_RE` en `app.js`, aplicado en `extractFlights` tras calcular `duty` y antes del aviso de horas extra: cada hora tiene que caer en su ventana (report 30 min–4 h antes de la salida en origen, con caída al día anterior si es mayor; fin de servicio llegada..llegada+3 h en destino). Solo vale con la palabra `Duty` delante y solo si `!rep`/`!duty` y sin `continuation`. Un rango que no encaja (`Duty 08:00-16:00` para salida 08:15/llegada 12:50) sigue ignorándose, igual que `Training`/`SBY` y el rango pelado sin `Duty`.
2. **Etiquetas de transporte/hotel que faltaban**: `Pick-up 15:00` (con guion), `Transport 15:00` / `15:00 Transport` y `Holiday Inn Dubai 15:00` se leían como fin de servicio (evento hasta 2 h 10 min tarde). En `NON_DUTY_LABEL_RE` y `PLACE_LABEL_RE`: `PICKUP` → `PICK[- ]?UP`, añadidos `TRANSPORT(?:E|ATION)?` y `HOLIDAY\s+INN`; en `AFTER_LABEL_RE`, `TRANSPORT(?:E|ATION)?`. `ETD|ETA|STD|STA` van solo a `NON_DUTY_LABEL_RE` (no al lookback de 48 caracteres de `PLACE_LABEL_RE`, que descalificaría un fin de servicio pelado tras una línea STD/STA). El hotel EN LA MISMA LÍNEA detrás de la hora (`15:00 Holiday Inn`, `15:00 Hotel Melia`) es el check-in, no el fin de servicio: nuevo chequeo en `timeHasNonDutyLabel` que solo mira hasta el siguiente salto de línea y antes de la siguiente hora — así `13:20 Layover 25:05 Hotel Melia Sky` (pin del ciclo 11) sigue siendo fin de servicio 13:20, y `13:20` seguido del hotel en la LÍNEA SIGUIENTE también se mantiene. El primer intento de este chequeo (sin cortar en la siguiente hora) rompió el pin del ciclo 11 y se corrigió antes de cerrar el ciclo.
3. **`ETD 13:20` / `Estimated 13:20` tras la llegada se leían como fin de servicio** (evento hasta las 12:20Z en vez de 11:50Z): se corrige con el punto 2 (ETD/ETA/STD/STA en `NON_DUTY_LABEL_RE`) y con la normalización de `Scheduled/Estimated` (punto 5). `STD 08:15` antes del vuelo ya no se toma como report (el evento empezaba 1 h antes, 04:15Z en vez de 05:15Z).
4. **Hora de llegada repetida como fin de servicio**: `STA 12:50`, `ETA 12:50`, `Arr 12:50` o `12:50` repetidos tras el vuelo ponían `dutyEnd=12:50` (y en `12:50 13:20` el 12:50 ganaba al 13:20 real). En `dutyEndFromSegment`, las horas iguales al reloj de la llegada en destino se excluyen antes del tope de 2 horas (la llegada repetida no es una hora sin explicar). `localParts` ahora devuelve también `h` y `mi`. Si el fin de servicio coincidiera de verdad con la llegada, el evento termina igual en la llegada: no se pierde nada, solo la etiqueta.
5. **`Scheduled/Estimated`**: `Scheduled 08:15 Estimated 08:45` se ignoraba sin aviso de retraso. En `dedupEstimatedTimes`, al inicio de cada línea, `Scheduled` → `STD` y `Estimated` → `ETD` (solo cuando la hora viene justo detrás, con o sin dos puntos), para que se aplique la lógica ETD/ETA existente (duplicado igual se quita, posterior marca DELAYED).
6. **Aeropuerto OPO (Oporto) en la tabla**: Emirates vuela DXB–OPO desde el 2 de julio de 2019 (EK197 DXB 09:15 → OPO 14:30, EK198 OPO 17:35 → DXB 04:15+1; zona `Europe/Lisbon`), verificado por búsqueda web. Va entre OKA y ORD (la tabla es alfabética). La tabla pasa a **238 aeropuertos**. KBL (Kabul) se comprobó y NO se añade (Emirates no vuela).
7. **Toast invisible en la vista Magic**: `.toast` tenía `z-index: 50` y `#magic-mode-view` es `position: fixed; z-index: 100`; los avisos (`Compartido. Elige Calendario…`, errores) quedaban detrás del overlay. Ahora `.toast` tiene `z-index: 200` en `styles.css`.
8. **Bug de `?roster=` (Atajo de iOS)**: con `?roster=<roster diciembre 2026>`, `convert()` corría (24 filas de vista previa, .ics con EK185) pero `updateMagicStats()` nunca se llamaba: estadísticas en 0, botón de exportar desactivado (la usuaria no podía importar), cómo funciona visible y título en `Esperando tu roster…`. Ahora al final de `convert()` en `ui.js` (tras `refreshICS()`), se llama a `updateMagicStats()` y, si `events.length > 0`, a `hideMagicHowto()`. Esto también arregla que convertir desde `Revisar eventos` dejaba las estadísticas Magic obsoletas al volver. `handleMagicData` ya las llama después de `convert()` (doble llamada idempotente, sin problema). Con un `?roster=` ilegible, las instrucciones siguen visibles (el `hideMagicHowto` solo corre con eventos).

- Controles documentados que NO son fallos y no deben cambiarse: `+1` contradictorio (`13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1`, duración 32 h) rechaza el vuelo con aviso; `HOLIDAY` solo queda como día sin asignación (no se añade como libre: `Holiday Inn` es hotel); RST, LOA, GND, MAT, PAT, HOL, SAB, LDO no se interpretan a propósito; AJA1/SL21 sin horas no inventan horas; el origen de la barra de waypoints es fijo DXB/Dubai Base (diseño v2, no tocar); la ruta por nombre de ciudad no se inventa (Londres/Nueva York/Tokio son ambiguos).

### 34.2 Pruebas

- `test-rostercal-ciclo26.mjs` (53 comprobaciones): rango Duty (antes, después, misma línea, con dos puntos, guion largo, con Bus detrás, con Duty End etiquetado, otro vuelo), guardas (rango que no encaja, Training, SBY, rango pelado sin `Duty`, Duty End etiquetado), etiquetas Pick-up/Pickup/Transport/15:00 Transport/Holiday Inn Dubai 15:00/15:00 Holiday Inn/15:00 Hotel Melia, controles de hotel en línea siguiente y del ciclo 11 (`Layover 25:05 Hotel`), ETD/ETA/STD/STA, llegada repetida (Arr, `12:50 13:20`, `13:20 12:50`, sola), Scheduled/Estimated (retraso, iguales sin aviso, Estimated de llegada, con dos puntos), OPO (destino, ida y vuelta con layover, control KBL), controles `+1`, HOLIDAY, Report 06:45, Duty rango que no se cuela al vuelo siguiente del mismo día, diciembre 2026 (24 eventos, 6 vuelos, EK185 04:15Z/11:50Z con evento 02:45Z→12:20Z, EK186 14:30Z/21:00Z con evento 13:25Z→21:30Z, 4 sin interpretar) y .ics v3.25.
- `test-rostercal-ciclo26-ui.mjs` (45 comprobaciones): `?roster=` con diciembre 2026 (24 filas, stats 6/24, export activado, cómo funciona oculto, subtítulo con 24 eventos, título Diciembre 2026, .ics con EK185), `?roster=` ilegible (0 eventos, stats 0, export desactivado, cómo funciona visible, subtítulo de aviso), convertir desde Revisar eventos (pegado manual 24 eventos → revisar → generar con 1 vuelo → volver: stats 1/1, no 6 obsoletos), toast con z-index 200 por encima de la Magic (100), versión v3.25 (pie, caché del service worker, .ics de ejemplo), OPO en `airports.js`, y sin `supabase` ni URLs externas en los 9 archivos (salvo rostercal.click y namespace SVG).
- Total acumulado: **2196 comprobaciones, 0 fallos.** Las 50 suites en verde tras los cambios. Nota de recuento: las 48 suites anteriores miden **2098**, no 2058 como se documentó en la v3.24 — el mismo desliz de recuento que ya se señaló en §33.6 (se sumaron cifras viejas en vez de medir). El total nuevo es el medido de nuevo, suite por suite, no la suma de cifras viejas. Las nuevas aportan 98 (53 + 45).
- Los pines de versión de todas las suites antiguas se actualizaron de v3.24 a v3.25 y los pines de aeropuertos de 237 a 238. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas salvo el enlace a rostercal.click y el namespace SVG.**
- El `.ics` de ejemplo se regeneró con la v3.25 (PRODID v3.25, 24 eventos, CRLF, máx. 75 octetos por línea).
- La pista de formatos de `index.html` menciona ahora el rango Duty, Scheduled/Estimated y las horas de transporte/hotel tras el vuelo.

### 34.3 Publicación — PR #2 (main ya lleva la v3.23 fusionada)

- La v3.25 va en la **rama `rostercal-v3.24`** (la misma del PR #2, que sigue sin fusionar), con push-files (manifiesto en `~/workspace/rostercal-v3.24-paths.txt`, registro de sync en `~/workspace/rostercal-mejorado.muse-github-snapshot-sync.json`). **NO se fusiona**: la fusión la hace la usuaria desde GitHub.
- Manifiesto de §11 actualizado con estos cambios: versión **v3.25**, pruebas **2196**, aeropuertos **238**, códigos **111**, y se añaden `test-rostercal-ciclo26.mjs` y `test-rostercal-ciclo26-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.25.
- Pendiente de verificar en el teléfono real: el flujo Magic entero en el iPhone (bookmarklet en la vista Print → iframe → importar) con el diseño restaurado, que es el flujo que usa la usuaria de verdad; y sigue pendiente revocar la clave de Supabase de la v2.

## 35. Ciclo 27 — v3.26: "local" tras la hora, from/to con horas peladas, ruta con guion y Magic que no se quedaba con lo viejo (2026-12-13)

Sondas de 45 + 25 casos de parser y 14 de UI contra la v3.25 (archivos en `/tmp`, que se limpia entre turnos; se recrearon como `/tmp/sonda27.mjs`, `/tmp/sonda27-ui.mjs` y `/tmp/sonda27b.mjs` para la segunda vuelta). Los 7 fallos reales, todos reproducidos antes de arreglarlos:

### 35.1 Los 7 arreglos

1. **"local" tras la hora** (`13-Dec-26 EK185 DXB 08:15 local BCN 12:50 local`): el vuelo se perdía entero. Nuevo strip en la cadena de limpieza de `splitDayBlocks` en `app.js`: solo tras una hora válida y con límite de palabra (`08:15 locality` no se toca; `All times are in local` tampoco, porque ahí "local" no va tras una hora). También quita `local time` y `(local)` / `(local time)`. El primer intento del strip se comía el espacio tras "local" y dejaba `08:15BCN`, que rompía el vuelo igual: ahora solo se quitan ` time` y el `)` de `(local)`, nunca el espacio.
2. **Frase from/to con fecha y las dos horas peladas** (`Flight EK185 from DXB to BCN 13-Dec-26 08:15 12:50`): la reescritura del ciclo 25 exigía etiquetas Dep/Arr. Dos reescrituras nuevas en `normalizeLabelledFlights` (fecha antes o después de las horas, con `on` opcional), con constante `FROM_TO_DATE` (fecha con mes en letras, ISO o numérica) y guardas de aeropuertos/horas válidas. También vale sin `from` (`EK185 DXB to BCN 13-Dec-26 08:15 12:50`).
3. **Fecha al final con departs+arrives en la misma línea** (`DXB to BCN, EK185, departs 08:15, arrives 12:50, 13-Dec-26`): salía "No se encontró ninguna fecha". Causa raíz: la forma pareada borraba la fecha de la línea de llegada cuando la salida ya trae fecha, pero aquí salida y llegada están en la **misma línea**, así que la fecha borrada era la única del vuelo. Ahora la forma pareada solo borra la fecha de llegada si `arr.lineIndex !== dep.lineIndex`. El par pareado de dos líneas sigue sin crear día fantasma (pin del ciclo 12: llegada 14 dic, sin evento el 14).
4. **Fecha numérica + hora + EK + ruta con guion** (`13/12/26 08:15 EK185 DXB-BCN 12:50`, igual con `13-12-26` y `2026-12-13`): se leía al revés, la 12:50 como salida y la llegada como "falta". Las reescrituras ISO y de mes en letras ahora toleran `ORG-DEST` con guion, y hay una reescritura nueva de fecha numérica + hora + EK + ruta. Guarda: si tras el origen viene otra hora, es el report y no se toca (`13/12/26 06:45 EK185 DXB 08:15 BCN 12:50` → report 06:45, salida 08:15).
5. **Una sola hora tras la ruta con guion** (`13-Dec-26 EK185 DXB-BCN 12:50`): se decía "falta la hora de llegada (salida 12:50 DXB)" y la usuaria iba a buscar una llegada que ya tenía (en el EK185 real la 12:50 ES la llegada). Las entradas `reH` de `findIncompleteFlights` llevan ahora `singleTime: true` y el aviso dice "solo trae una hora (12:50 BCN)", sin afirmar que es salida ni llegada. El vuelo NO se importa en ningún caso.
6. **"Dep 08:15" delante del número** (`Dep 08:15. EK185 DXB BCN 12:50 13-Dec-26`): el vuelo se perdía entero (la forma pareada necesita Dep y Arr). Nueva reescritura tras el strip de etiquetas en `normalizeLabelledFlights`: `Dep`/`Departs`/`Departure` + hora + EK + origen + destino + hora → forma canónica. Con punto o sin él. Guarda: si tras el origen viene otra hora, la de `Dep` es el report (`13-Dec-26 Dep 08:15 EK185 DXB 09:00 BCN 12:50` → report 08:15, salida 09:00).
7. **La vista Magic quedaba con las estadísticas del roster anterior tras Limpiar** (o convertir con el cuadro vacío): la tarjeta seguía mostrando 24 eventos con Importar activado, pero al pulsarlo no pasaba nada (`importICS` rechaza el `.ics` vacío en silencio) — un botón muerto. En `ui.js`, `updateMagicStats()` ya no hace early-return con `!lastResult`: con `lastResult` null los eventos son `[]`, el título del mes vuelve a "Esperando tu roster…", el destino a INTL/Global Network y el botón de exportar se desactiva; `resetResult()` la llama. Y el subtítulo ahora pluraliza bien ("1 evento de calendario verificado", antes "1 eventos…"). El pin de `test-rostercal-ciclo26-ui.mjs:146` se actualizó con el cambio deliberado.

- Controles documentados que NO son fallos y no deben cambiarse: la ruta DESPUÉS de las etiquetas Departure/Arrival no se resuelve (limitación conocida, nunca funcionó); la vuelta sin su propia fecha cae en el día de la ida (la fecha no se inventa); `+1` contradictorio rechaza el vuelo con aviso; `HOLIDAY` solo queda como día sin asignación; RST, LOA, GND, MAT, PAT, HOL, SAB, LDO no se interpretan a propósito; AJA1/SL21 sin horas no inventan horas; el origen de la barra de waypoints es fijo DXB/Dubai Base (diseño v2, no tocar); la ruta por nombre de ciudad no se inventa (Londres/Nueva York/Tokio son ambiguos).

### 35.2 Pruebas

- `test-rostercal-ciclo27.mjs` (41 comprobaciones): "local" (tras salida y llegada, entre paréntesis, mayúsculas, "local time", "(local time)", cabecera "All times are in local", guarda "locality"), from/to (fecha y dos horas, fecha numérica, fecha ISO, horas antes de la fecha, sin "from"), fecha al final (con comas, sin comas, fecha primero, control par pareado sin día fantasma, control par pareado clásico con report), fecha numérica + ruta con guion (con `/`, con `-`, con espacios, ISO, mes en letras, guarda del report), una sola hora tras la ruta (aviso neutro con 12:50 y con 08:15, ruta sin hora), "Dep 08:15" (con punto, sin punto, "Departure", guarda del report), SBY con horas, limitaciones documentadas (ruta tras etiquetas, vuelta sin fecha), diciembre 2026 (24 eventos, 6 vuelos, EK185 04:15Z/11:50Z con evento 02:45Z→12:20Z, EK186 14:30Z/21:00Z con evento 13:25Z→21:30Z, 4 sin interpretar, 15/20/24 sin evento) y .ics v3.26.
- `test-rostercal-ciclo27-ui.mjs` (36 comprobaciones): ROSTER_DATA diciembre → Limpiar (stats 0, export desactivado, título "Esperando tu roster…", destino INTL/Global Network, subtítulo de aviso, .ics vacío, export tras Limpiar no comparte nada), convertir 1 vuelo tras limpiar (stats 1/1, subtítulo en singular, export activado), convertir vacío (stats 0, export desactivado, título a cero), segundo ROSTER_DATA distinto (stats 1, 1 fila, subtítulo en singular), ROSTER_DATA ilegible (stats 0, export desactivado, título a cero), solo XX/LV (2 eventos, 0 vuelos, "2 duties verificados"), solo inbound EK186 (1 vuelo, destino INTL), vuelo cancelado (0 eventos, aviso de cancelado, export desactivado), `?roster=` + `?magic=true` combinados (1 vuelo, sin BOOTED), versión v3.26 (pie, caché del service worker, .ics de ejemplo, pista con los formatos nuevos) y sin `supabase` ni URLs externas en los 9 archivos (salvo rostercal.click y namespace SVG).
- Total acumulado: **2273 comprobaciones, 0 fallos.** Las 52 suites en verde tras los cambios. Las nuevas aportan 77 (41 + 36). El total es el medido de nuevo, suite por suite, contando líneas `^PASS` (la primera medición de este ciclo con `"\nPASS"` dio 2222 porque se comía la primera línea PASS de cada suite; el recuento correcto es 2273).
- Los pines de versión de todas las suites antiguas se actualizaron de v3.25 a v3.26. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas salvo el enlace a rostercal.click y el namespace SVG.**
- El `.ics` de ejemplo se regeneró con la v3.26 (PRODID v3.26, 24 eventos, CRLF, máx. 75 octetos por línea).
- La pista de formatos de `index.html` menciona ahora "local" tras la hora, "Dep 08:15" delante del número, from/to con horas peladas y fecha numérica con ruta con guion.

### 35.3 Publicación — PR #2 (main ya lleva la v3.23 fusionada)

- La v3.26 va en la **rama `rostercal-v3.24`** (la misma del PR #2, que sigue sin fusionar), con push-files (manifiesto en `~/workspace/rostercal-v3.24-paths.txt`, registro de sync en `~/workspace/rostercal-mejorado.muse-github-snapshot-sync.json`). **NO se fusiona**: la fusión la hace la usuaria desde GitHub.
- Manifiesto de §11 actualizado con estos cambios: versión **v3.26**, pruebas **2273**, aeropuertos **238**, códigos **111**, y se añaden `test-rostercal-ciclo27.mjs` y `test-rostercal-ciclo27-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.26.
- Pendiente de verificar en el teléfono real: el flujo Magic entero en el iPhone (bookmarklet en la vista Print → iframe → importar) con el diseño restaurado, que es el flujo que usa la usuaria de verdad; y sigue pendiente revocar la clave de Supabase de la v2.

## 36. Ciclo 28 — v3.27: código antes del rango, rango mes-primero, año de 4 cifras en rangos y Dep/Arr delante del número (2026-12-13)

Sondas de 40 casos de parser contra la v3.26 (archivo en `/tmp`, que se limpia entre turnos; se recreó como `/tmp/sonda28.mjs` para la primera vuelta y se repitió para la segunda). Casi todo pasaba; los 2 fallos reales, ambos reproducidos antes de arreglarlos, más 2 arreglos de texto/interfaz:

### 36.1 Los 6 arreglos

1. **Código ANTES del rango** (`LV 06-Dec-26 – 11-Dec-26`, `XX 06-Dec-26 – 08-Dec-26`, `LV 06-11 Dec 26`, `LV 06-Dec-26 to 11-Dec-26`, `LV 06-Dec-26–11-Dec-26` sin espacios, `lv` en minúsculas, `SBY 06-Dec-26 – 11-Dec-26 08:00-16:00`, `AJA1 16-Dec-26 – 17-Dec-26`, `LV 01-Dec-26 to 31-Dec-26`, `LV 28-Dec-26 – 03-Jan-27`, `TOIL 06-Dec-26 – 08-Dec-26`, `LV 28-02 Jan 27`): 0 eventos, "No se encontró ninguna fecha". Causa: el código solo se buscaba en la cola del rango; con el código delante, los marcadores se quitaban como si fueran el encabezado del mes (`01-Dec-26 to 31-Dec-26`) y el texto entero se rechazaba como "sin fechas" — 6 días de vacaciones perdidos. Ahora, en `splitDayBlocks` de `app.js` y antes de buscar los marcadores, el código se mueve a la cola del rango (con separador normalizado a `" - "`), en tres formas: rango día-primero completo, rango corto con mes compartido y rango mes-primero (ver 3). Todo validado con `codeMetaFor` (`LV`, `XX`, `SBY`, `AJA1`, `TOIL`, `RECURRENT`, `DUTY`, `RESERVE` sí; `EK185`, `6185`, `EK`, `TRIP`, `DUBAI` no). Una cabecera de viaje mes-primero (`Dec 13 - 14, 2026 EK185...`) NO se reescribe a propósito. `AJA1` en rango sigue sin inventar horas (2 días sin interpretar).
2. **Año de 4 cifras en rangos** (`6-Dec-2026 - 11-Dec-2026 LV`, `06-Dec-2026 to 11-Dec-2026 LV`, `LV 06-Dec-2026 - 11-Dec-2026`): daban 1 evento (el 11) en vez de 6. Causa raíz: `rangeRe2`, `rangeRe` y el `DATE_DMY` del propio arreglo 1 usaban `(?:\d{2}|\d{4})` — el año se partía en "20" + "26", el día final caía en 2020 y el rango no se expandía. Es el mismo desliz que el ciclo 20 ya había cazado en `rangeSharedHeadRe` (que sí tenía `\d{4}|\d{2}` con su comentario). Ahora los tres usan `\d{4}|\d{2}`. Los demás regex con `(?:\d{2}|\d{4})` (`reA2`, `reF`, `reD`, `reB`, `reC`, `FROM_TO_DATE`, `rangeShortRe`, `rangeSharedRe`) llevan el guarda `(?![\d:])` tras el año o un separador que fuerza el retroceso, así que no se tocan.
3. **Rango mes-primero** (`December 6 - 11, 2026 LV`, `LV December 6 - 11, 2026`, `LV December 28 - January 3, 2027`, `Dec 6 - 11, 2026 LV`, `December 6 to 11, 2026 LV`, `LV December 6 - 11, 26`): ningún regex lo entendía; con código detrás solo se importaba el último día, y con código delante nada. Ahora, en `splitDayBlocks` y antes de los marcadores, el rango mes-primero se pasa a día-primero (`6-Dec-2026 - 11-Dec-2026 LV`), solo para rangos de duty (con código delante o detrás; cruce de año resta un año al inicio; año de 2 o 4 cifras). Un rango pelado sin código (`December 6 - 11, 2026`) no se expande: no crea días fantasma.
4. **Etiquetas Dep/Arr DELANTE del número** (`Dep 08:15 Arr 12:50 EK185 DXB BCN 13-Dec-26`, con fecha primero, ruta con guion, palabras completas, con report, en dos líneas): salía un vuelo falso **DXB→DXB** con la llegada en hora de Dubái (08:50Z). Causa: en la forma par de `normalizeLabelledFlights`, el destino se tomaba como el PRIMER aeropuerto tras la etiqueta "Arr", que es DXB (el origen, que viene tras el número), no BCN. Ahora `labelled` devuelve también los códigos en orden (`findCodesIn`) y el destino es el primer token distinto del origen cuando no hay paréntesis (con fallback al primero si no hay otro, p. ej. la vuelta a DXB: `Dep 15:30 Arr 01:00 EK186 BCN DXB 14-Dec-26` → BCN→DXB 14:30Z→21:00Z). El paréntesis sigue mandando si existe. El orden clásico (`EK185 DXB Dep 08:15 Arr 12:50 BCN`) sigue DXB→BCN.
5. **El marcador "Roster → Calendario" ya no manda a un botón que no existe** (`ui.js` `BOOKMARKLET` y `bookmarklet.js`): decían "Abre RosterCal y pulsa Pegar roster y generar", pero esa pantalla ya no es la cara de la app. Ahora dicen "Abre RosterCal y pégalo en la tarjeta, en «¿No llegó el roster? Pégalo a mano»." La cabecera de `bookmarklet.js` aclara que el flujo de 1 toque es el marcador Magic de rostercal.click y este es el plan B. El código `javascript:` de `ui.js` y de `bookmarklet.js` es idéntico (pin en la suite de UI).
6. **El cuadro de pegado manual de Magic se limpia tras generar** (`ui.js`, handler de `magic-btn-manual-go`): quedaba el texto viejo en el cuadro y se podía volver a importar el mismo roster por despiste. Ahora se vacía (`magic-manual-input` a `""`) y se cierra al generar.

- Controles documentados que NO son fallos y no deben cambiarse: la ruta DESPUÉS de las etiquetas Departure/Arrival no se resuelve (limitación conocida, nunca funcionó — la sonda inicial parecía un fallo, pero el input estaba mal formado: la ruta y el número van ANTES de las etiquetas, como en la página Trip real; con la forma correcta se importa); la vuelta sin su propia fecha cae en el día de la ida (la fecha no se inventa); `+1` contradictorio rechaza el vuelo con aviso; `HOLIDAY` solo queda como día sin asignación; RST, LOA, GND, MAT, PAT, HOL, SAB, LDO no se interpretan a propósito; AJA1/SL21 sin horas no inventan horas; el origen de la barra de waypoints es fijo DXB/Dubai Base (diseño v2, no tocar); la ruta por nombre de ciudad no se inventa (Londres/Nueva York/Tokio son ambiguos); un `SBY` con horas pero sin fecha no tiene día (sin fecha no hay evento).

### 36.2 Pruebas

- `test-rostercal-ciclo28.mjs` (52 comprobaciones): código antes del rango (LV, XX, corto con mes compartido, con `to`, sin espacios, minúsculas, SBY con horas 04:00Z→12:00Z, AJA1 sin horas inventadas, mes entero 31 días, cruce de año 7 días, TOIL, corto cruzando de mes, código después como control), año de 4 cifras (rango con guion, con `to`, código antes, año de 2 cifras como control, encabezado del mes sin código con guion y con `to` sin días), rango mes-primero (con código detrás y delante, cruce de año, abreviado, sin código sin fantasma, año de 2 cifras, con `to`), Dep/Arr delante (fecha al final y al principio, ruta con guion, palabras completas, con report 02:45Z, en dos líneas, clásico como control, vuelta a DXB, Trip multilínea con ruta arriba y con número en la línea de salida), controles (cabecera de viaje, cabecera mes-primero con vuelo, encabezado `01-31 Dec 2026`, SBY con horas, `EK185 13-14 Dec 2026` no es rango de duty, cabecera `December 2026` + fila pelada, ruta tras etiquetas, vuelta sin fecha) y diciembre 2026 (24 eventos, 6 vuelos, EK185 04:15Z/11:50Z con evento 02:45Z→12:20Z, EK186 14:30Z/21:00Z con evento 13:25Z→21:30Z, 4 sin interpretar, 15/20/24 sin evento) y .ics v3.27.
- `test-rostercal-ciclo28-ui.mjs` (26 comprobaciones): abrir el cuadro manual, pegar 1 vuelo (stats 1/1, cuadro vacío y cerrado, export activado), pegar el rango LV (6 eventos, 0 vuelos, 6 filas, "6 duties verificados", cuadro vacío otra vez), marcador (texto nuevo en `bookmarklet.js` y en `ui.js`, sin el texto viejo, mismo código en ambos, copiar al portapapeles con el `javascript:` correcto), ROSTER_DATA con el rango (6 eventos, export activado) y con Dep/Arr delante (1 vuelo a BCN/Barcelona), ROSTER_DATA diciembre (24 eventos, 6 vuelos, título Diciembre 2026), versión v3.27 (pie, caché del service worker, .ics de ejemplo, pista con los formatos nuevos) y sin `supabase` ni URLs externas en los 9 archivos (salvo rostercal.click y namespace SVG).
- Total acumulado: **2351 comprobaciones, 0 fallos.** Las 54 suites en verde tras los cambios. Las nuevas aportan 78 (52 + 26). El total es el medido de nuevo, suite por suite, contando líneas `^PASS`.
- Los pines de versión de todas las suites antiguas se actualizaron de v3.26 a v3.27. Sintaxis de los JS verificada (`node --check`). **Ningún archivo de código contiene "supabase" ni URLs externas salvo el enlace a rostercal.click y el namespace SVG.**
- El `.ics` de ejemplo se regeneró con la v3.27 (PRODID v3.27, 24 eventos, CRLF, máx. 75 octetos por línea).
- La pista de formatos de `index.html` menciona ahora las dos etiquetas delante del número (`Dep 08:15 Arr 12:50 EK185 DXB BCN`), el código antes del rango (`LV 06-Dec-26 – 11-Dec-26`) y el rango mes-primero (`December 6 - 11, 2026 LV`).
- Las listas de pruebas de `README.md` y `PR_DESCRIPTION.md` se pusieron al día con los recuentos medidos de cada suite (a la del PR le faltaban las líneas del ciclo 27 y varios recuentos estaban desactualizados; el total de ambas decía 2196, que era el de la v3.25).

### 36.3 Publicación — rama nueva `rostercal-v3.27`

- La v3.27 va en la **rama nueva `rostercal-v3.27`** (desde `main`, cabeza `1f79ef8c` con la v3.26 fusionada), con push-files (manifiesto en `~/workspace/rostercal-v3.27-paths.txt`, registro de sync en `~/workspace/rostercal-mejorado.muse-github-snapshot-sync.json`), y PR nuevo contra `main`. **NO se fusiona**: la fusión la hace la usuaria desde GitHub.
- Manifiesto de §11 actualizado con estos cambios: versión **v3.27**, pruebas **2351**, aeropuertos **238**, códigos **111**, y se añaden `test-rostercal-ciclo28.mjs` y `test-rostercal-ciclo28-ui.mjs` a los archivos del PR. La descripción del PR (`PR_DESCRIPTION.md`) está actualizada a v3.27.
- Pendiente de verificar en el teléfono real: el flujo Magic entero en el iPhone (bookmarklet en la vista Print → iframe → importar) con el diseño restaurado, que es el flujo que usa la usuaria de verdad; y sigue pendiente revocar la clave de Supabase de la v2.
