# Prompt para Codex: optimización de procesos y memoria de TalkToPi

Analiza este repositorio de TalkToPi y optimiza de forma segura los procesos y el uso de memoria de la aplicación. No te limites a reducir el número que aparece en el Administrador de tareas: identifica qué procesos son necesarios, cuáles sobran, cuánto duran y qué recursos consumen.

## Contexto confirmado en el código

- Es una aplicación Electron con React/Vite.
- `electron/pi-runtime.cjs` resuelve Pi ejecutando el CLI incluido con `process.execPath` y `ELECTRON_RUN_AS_NODE=1`; estos procesos podrían aparecer como `node`.
- `electron/main.cjs` mantiene clientes Pi en `clients` y tiene `PI_IDLE_TIMEOUT` de 5 minutos.
- Hay workers Python para voz/transcripción, síntesis Kokoro, servidores de proyectos iniciados con `spawn` y varias `BrowserWindow` (principal, dock de llamada y ventanas de terminal).
- Las instantáneas del Administrador de tareas solo muestran nombres `electron`/`node` y uso de RAM; no demuestran por sí mismas qué módulo o servicio pertenece a cada PID.

## Tarea

1. Inspecciona el ciclo de vida completo de procesos y ventanas en `electron/main.cjs`, `electron/pi-runtime.cjs`, `whisper/*.py`, el preload y las partes de `src` que inician llamadas, voz, proyectos y ventanas. Sigue cada `spawn`/`fork`/`BrowserWindow`, sus eventos de salida/error, reinicios, limpieza y cierre de la app.
2. Clasifica cada proceso por función: proceso principal Electron, renderers/Chromium, Pi por chat, workers de Moonshine/dictado, worker TTS, servidores de proyectos y herramientas auxiliares. Determina qué procesos son persistentes, cuáles se pueden compartir/reutilizar y cuáles deberían detenerse cuando quedan inactivos. No asumas que todo `node` pertenece a Pi ni que cada `electron` adicional es redundante.
3. Busca causas concretas de procesos o memoria retenidos: clientes Pi no usados, workers iniciados antes de necesitarse, ventanas ocultas que siguen vivas, listeners/timers que impiden cerrar, procesos hijos huérfanos, buffers/logs/historiales sin límites, renderers cargando toda la aplicación para ventanas auxiliares y reinicios duplicados.
4. Antes de modificar, presenta un diagnóstico breve con referencias a archivos/funciones y separa hechos de hipótesis. Propón cambios ordenados por beneficio, riesgo y compatibilidad.
5. Implementa solo mejoras justificadas y de bajo riesgo. Conserva el comportamiento de chats, llamadas, voz, sesiones, terminales y servidores. No mates procesos por nombre globalmente, no cierres procesos activos, no cambies arbitrariamente el número de agentes simultáneos y no elimines funciones para bajar el contador.
6. Prioriza, si el análisis lo confirma:
   - cerrar Pi inactivo de forma fiable y configurable, respetando procesos ocupados, participantes de llamada, colas y aprobaciones pendientes;
   - iniciar workers de voz solo cuando se necesiten y cerrarlos tras inactividad con limpieza fiable;
   - evitar crear ventanas auxiliares hasta que se usen y destruirlas al cerrarlas si es seguro, en vez de dejarlas ocultas;
   - asegurar que cada proceso hijo tenga una única instancia, manejo de error/exit y cierre coordinado al salir de la app;
   - mantener logs y buffers acotados;
   - reducir trabajo de renderizado/estado y memoria en ventanas auxiliares sin debilitar `contextIsolation`, `sandbox` ni seguridad.
7. Añade o actualiza pruebas para los ciclos de inicio, reutilización, inactividad, cierre y errores. Ejecuta `npm test` y `npm run build`; corrige regresiones.
8. Al final informa qué cambiaste, los procesos/memoria que razonablemente podría reducir, qué no se puede inferir de los nombres `node`/`electron` y cómo medir antes/después en Windows. No afirmes una reducción cuantificada si no la mediste.

**Importante:** no fusiones varios agentes Pi en una sola sesión/proceso sin verificar las implicaciones de aislamiento, concurrencia, directorio de trabajo e identidad de sesión. Mantén las sesiones Pi independientes y la seguridad actual.
