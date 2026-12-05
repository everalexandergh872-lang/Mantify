# Estatus de equipos · guía

## Publicar (una sola vez)
1. **Reglas:** Firebase Console → Firestore Database → Reglas → pega el contenido de `firestore.rules` → **Publicar**. Sin este paso el apartado muestra un aviso de permisos.
2. **Archivos:** sube al repositorio los archivos del paquete respetando las carpetas. GitHub Pages publica solo. `sw.js` ya trae la versión nueva.
3. **Maestro:** como planner, Estatus de equipos → Configuración → *Importar lista de equipos* (hoja `Equipos`). Revisa la vista previa antes de confirmar. Actualiza por código; no borra equipos.
4. **Días anteriores (opcional):** Historial → *Importar días anteriores*. `Registro` carga un día con detalle; `Historial` carga solo totales. Hazlo antes de crear el primer reporte, para que se copie el último día.

## Uso diario
1. Reporte → **Nuevo reporte del día**. Copia el último día cerrado; los equipos nuevos entran como OPERATIVO.
2. Cambia estados con un toque. En INOPERATIVO o CON PARO completa horas (0 o más) y motivo. Se guarda solo.
3. Revisa **Vista previa**, descarga PDF o Excel si necesitas.
4. **Cerrar día y guardar en historial.** Elige en la lista el supervisor o jefe del V°B°: su firma registrada y su nombre salen en el cajetín al final del PDF. Si firma otra persona distinta de quien cierra, se pide confirmar su autorización y el PDF indica quién la insertó. El día queda congelado; al reabrirlo, el V°B° se borra.

Historial: indicadores, tendencia de 30 cierres, filtro por fechas, exportación a Excel. *Por equipo*: línea de tiempo, días y horas inoperativas, motivos. *Comparar*: dos fechas.

## Permisos
| Acción | Técnico | Supervisor | Jefe de mantto. | Planner |
|---|---|---|---|---|
| Crear y capturar borrador | sí | sí | sí | sí |
| Cerrar el día | no | sí | sí | sí |
| Reabrir (queda en auditoría) | no | no | sí | sí |
| Configuración (categorías, logo) | no | sí | sí | sí |
| Importar días anteriores | no | no | sí | sí |
| Importar equipos / eliminar borrador | no | no | no | sí |

La visibilidad del apartado se ajusta en Admin → Apartados visibles por perfil.

## Datos
| Especificación | En Mantify |
|---|---|
| equipment | colección `fleet` (código=`code`, tipo=`category`, `plate`, `serialNumber`, `model`, `brand`, `year`, `provider`, `location`, `clase`; activo = no está excluido de "Estatus de equipos") |
| equipment_category_map y categorías | `es_config/general` (`cats`, `map`) |
| status_report + status_report_item | `es_reportes/{AAAA-MM-DD}`, con `items` como copia dentro del documento |
| auditoría | `es_auditoria` (solo se agrega) |

Firestore no usa migraciones: las colecciones se crean al escribir; el control está en `firestore.rules`.

## Decisiones y límites
- Una fecha = un reporte. Es una sola unidad minera por proyecto Firebase.
- Las columnas por categoría del Historial muestran el % de disponibilidad.
- La validación de motivo y horas se hace en la aplicación; las reglas de Firestore controlan quién crea, cierra y reabre, pero no revisan equipo por equipo.
- Crear y capturar toleran mala señal solo parcialmente: crear, cerrar y reabrir requieren conexión.
- La pantalla carga los últimos 120 reportes ("Cargar más antiguos" en Historial amplía la lista; la comparación usa los cargados).

## Pruebas
- `node --test tests/estatus.test.js`
- Reglas: `npx firebase emulators:exec --only firestore --project demo-t "node tests/estatus-rules.test.mjs"`
