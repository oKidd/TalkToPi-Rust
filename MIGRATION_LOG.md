# Registro de migración Electron → Tauri

## Estado inicial — 2026-12-08

### Trabajo ya implementado
- Migración de la interfaz a React/Vite y backend Tauri 2; puente compatible en `src/tauri-bridge.ts` y backend en `src-tauri/src/lib.rs`.
- Funciones portadas previamente: chats/grupos y streaming de Pi, cola persistida, aprobaciones, proyectos/terminales, Git/GitHub, temas, feed/traducciones, voz/dictado y accesibilidad.
- En la iteración anterior se añadió el dock flotante de llamada y sus controles, captura de pantalla solicitada por el usuario, respuestas habladas segmentadas, métricas de recursos, descarga de actualizaciones y generación de mensajes de commit.
- Instaladores Windows generados en `src-tauri/target/release/bundle/{msi,nsis}/`.

### Incidencias y decisiones conocidas
- Esta carpeta no contiene `.git`; `git status`/`git diff` no se pueden usar. No se simulará un diff: las revisiones se harán con inspección de archivos, compilación y pruebas. Proyecto Electron de referencia permanece solo lectura.
- La integración de llamadas, captura de pantalla, actualización y dictado todavía requiere validación interactiva en la app; compilar no confirma esos flujos.
- `cargo check` conserva una advertencia de asignación no usada en `src-tauri/src/lib.rs` (cerca de la acción Git). Vite avisa que el bundle principal supera 500 kB. Tauri también advierte que el identificador termina en `.app`; no se cambiará sin evaluar impacto sobre datos/instalaciones.
- No se encontraron marcadores de trabajo pendientes en código propio; las coincidencias amplias de `TODO` pertenecen a recursos de terceros empaquetados bajo `src-tauri/target` y se excluyen de la auditoría.

### Verificación heredada de la iteración anterior
- `npm test`: 54 pruebas aprobadas.
- `npm run build`: aprobado.
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado con la advertencia descrita.
- `npm run tauri:build`: instaladores MSI y NSIS generados.
- `python -m py_compile whisper/dictation_worker.py whisper/tts_worker.py whisper/tts.py`: aprobado.
- No se ejecutó prueba interactiva ni prueba en Windows limpio.

### Iteración — auditoría de paridad de acciones y cierre seguro

#### Cambios
- `src-tauri/src/lib.rs`: el dock ahora conserva y publica `selfDeafened`; abrir invitaciones desde el dock muestra, restaura y enfoca la ventana principal. El cierre de la ventana intercepta `CloseRequested`: si hay agentes Pi trabajando, evita el cierre y emite `talk:confirm-close`; confirmar y cancelar manejan su estado explícitamente. El cierre del instalador de actualización se permite sin disparar el diálogo de trabajo activo.
- `src/CallDock.tsx`: representa el estado de “silenciar voces” con etiqueta y estilo activos.
- `tests/tauri-action-parity.cjs`: nuevas comprobaciones estáticas de que las acciones del frontend llegan a Tauri, las acciones antiguas tienen sustitución documentada, y el dock/cierre mantienen esas garantías.
- `MIGRATION_LOG.md`: establecido como registro persistente y actualizado al cierre de esta iteración.

#### Incidencias, errores y decisiones
- La primera ejecución del nuevo test de paridad falló porque Electron conserva `whisperModel`, acción antigua que solo devuelve el estado; la interfaz actual ya selecciona idioma para Moonshine y no invoca esa acción. Se documentó como compatibilidad obsoleta, no como función perdida.
- La auditoría detectó que Tauri no solicitaba confirmación al cerrar con agentes ocupados; se portó usando `active_agents` y liberando el bloqueo de datos antes de cerrar para evitar reentrada/deadlock.
- No hay repositorio `.git` en el directorio: no fue posible generar ni revisar un `git diff`; se inspeccionaron las secciones afectadas y se añadieron pruebas de regresión. No se modificó el proyecto Electron de referencia.
- Quedan advertencias conocidas: asignación no usada en Rust, chunk Vite >500 kB e identificador Tauri terminado en `.app`.

#### Verificación
- `npm test`: **58 pruebas aprobadas**.
- `npm run build`: aprobado.
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado con la advertencia Rust conocida.
- `npm run tauri:build`: MSI y NSIS regenerados correctamente.
- `python -m py_compile whisper/dictation_worker.py whisper/tts_worker.py whisper/tts.py`, `node --check electron/main.cjs` y `node --check tests/tauri-action-parity.cjs`: aprobados.
- `git diff --check` y `git status` se intentaron; no se pudieron ejecutar porque no existe `.git`.
- No se ejecutó validación interactiva de la ventana de confirmación, audio ni dock, ni prueba en Windows limpio.

### Iteración — vigilancia de cambios externos en temas CSS

#### Cambios
- `src-tauri/Cargo.toml` y `src-tauri/Cargo.lock`: añadida la dependencia multiplataforma `notify` 6.1 para usar notificaciones del sistema de archivos, no sondeo periódico.
- `src-tauri/src/lib.rs`: añadido un watcher no recursivo en la carpeta de temas; filtra `.css` e `index.json`, agrupa ráfagas durante 180 ms, vuelve a listar temas y emite `talk:themes-changed`. También procesa eventos `NeedRescan` de notify para reconstruir el estado si el sistema avisa que pudo perder eventos. Guarda el watcher en `AppState` para mantenerlo activo mientras viva la app. Evita eventos duplicados comparando el resultado con el último publicado.
- `src-tauri/src/lib.rs`: `list_themes` ahora solo persiste el índice cuando descubre entradas nuevas; evita que una lectura del watcher reescriba el índice y cree un ciclo de eventos.
- `tests/tauri-action-parity.cjs`: verificación estática de watcher e idempotencia; `src-tauri/src/lib.rs`: pruebas de filtro de eventos, notificación nativa al crear un CSS externo y de que listar temas sin cambios no toca `index.json`.

#### Incidencias y decisiones
- Se eligió `notify` en vez de sondeo por temporizador; `cargo` pudo descargar y resolver `notify` 6.1.1 sin bloqueo.
- Durante la revisión se detectó que la versión anterior de `list_themes` reescribía `index.json` en cada consulta, lo que habría provocado un bucle de notificaciones. Se corrigió antes de habilitar el watcher.
- No se tocó `electron/main.cjs`; sigue siendo referencia de solo lectura.
- La carpeta sigue sin `.git`: no fue posible obtener un diff ni ejecutar `git diff --check`; se revisaron los bloques afectados por lectura y pruebas.

#### Verificación
- `npm test`: **59 pruebas aprobadas**.
- `npm run build`: aprobado.
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado con la advertencia Rust ya conocida.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **3 pruebas aprobadas**, incluyendo una prueba del watcher nativo al crear un CSS externo en una carpeta temporal de Windows.
- `npm run tauri:build`: MSI y NSIS regenerados.
- `node --check tests/tauri-action-parity.cjs` y `python -m py_compile ...`: aprobados.
- La prueba de sistema de archivos confirma que `notify` detecta una creación CSS en este equipo Windows, pero no verifica que una instancia Tauri abierta reciba/aplique el evento; tampoco se probó en Windows limpio.

### Iteración — cobertura de regresión para confirmación de cierre

#### Cambios
- `src-tauri/src/lib.rs`: extraje la selección de nombres de agentes activos a `active_agent_names`, usada por el mismo evento `CloseRequested`; añade manejo explícito de chats vacíos/malformados y omite chats activos sin nombre.
- `src-tauri/src/lib.rs`: añadí una prueba unitaria para confirmar que el diálogo enumera solo chats activos con nombre. No cambié la semántica de confirmación ni cancelación.
- `MIGRATION_LOG.md`: registro actualizado. No se modificó `src/App.tsx` ni el proyecto Electron.

#### Incidencias y decisiones
- Se priorizó una extracción pequeña del cálculo existente para probarlo sin construir otra instancia de Tauri; la confirmación nativa completa aún necesita validación en la ventana real.
- No existe `.git`; `git diff --check` y `git status` volvieron a fallar por ausencia del repositorio. Revisé manualmente el helper y su llamada dentro del evento de cierre.
- `npm run tauri:build` terminó correctamente. Persisten las advertencias ya conocidas de la asignación Rust, el chunk principal de Vite y el identificador Tauri terminado en `.app`.

#### Verificación
- `npm test`: **59 pruebas aprobadas**.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **4 pruebas aprobadas**, incluida la nueva prueba de nombres activos y las tres de temas CSS.
- `npm run tauri:build`: compilación de frontend/Tauri y generación MSI/NSIS aprobadas.
- `node --check tests/tauri-action-parity.cjs` y `python -m py_compile whisper/dictation_worker.py whisper/tts_worker.py whisper/tts.py`: aprobados.
- Sigue pendiente validar interactivamente cambios externos de temas y el diálogo de cierre/dock; tampoco se probó en Windows limpio.

### Iteración — ciclo externo de vida de temas CSS

#### Cambios
- `src-tauri/src/lib.rs`: añadí una prueba de regresión para crear, editar y eliminar un CSS externo y verificar que `list_themes` refleja su contenido, lo descubre desactivado y deja de devolverlo al borrarlo.
- Se conserva la prueba del watcher nativo de `notify` que detecta la creación CSS; las pruebas ejercitan detección y lectura del backend por separado, no simulan un `AppHandle` ni afirman entrega visual del evento.
- No se modificó la interfaz ni el proyecto Electron.

#### Incidencias y decisiones
- No hubo fallos en las pruebas. `git diff --check` no está disponible porque el directorio no contiene `.git`; revisé manualmente las secciones Rust afectadas.
- La build volvió a generar MSI/NSIS. Persisten las advertencias conocidas de Rust, chunk Vite >500 kB e identificador Tauri terminado en `.app`.

#### Verificación
- `npm test`: **59 pruebas aprobadas**.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **5 pruebas aprobadas**.
- `npm run tauri:build`: aprobado; MSI y NSIS generados.
- `node --check tests/tauri-action-parity.cjs` y `python -m py_compile whisper/dictation_worker.py whisper/tts_worker.py whisper/tts.py`: aprobados.
- No se pudo validar en una ventana Tauri abierta que el evento refresque visualmente el tema; siguen pendientes el diálogo de cierre/dock y una instalación en Windows limpio.

### Iteración — primer lote de paridad adicional (Git, dock y detección de comandos)

#### Cambios
- `src-tauri/src/lib.rs`: Git ahora implementa `checkoutRemote` con seguimiento de rama remota; valida que las rutas estén vigentes y limitadas, que `unstage` solo quite archivos preparados, que existan ramas/stashes/remotos y que los nombres/URLs sean válidos. `fetch`/`pull`/`push` usan las mismas opciones de seguridad que Electron; se contempla quitar archivos del stage en un repositorio sin `HEAD`.
- `src-tauri/src/lib.rs`: la detección manual de comando reconoce scripts `electron:dev`, `dev:electron`, `app:dev`, `dev`, `start` y `serve`, toma en cuenta los lockfiles de pnpm/yarn/bun y detecta proyectos Go.
- `src-tauri/src/lib.rs` y `src/CallDock.tsx`: el dock puede actualizar tamaño y posición según el contenido, dentro de límites, y el backend autoriza esas operaciones solo desde la ventana del dock. Se agregó feedback visual al hover y tamaño mínimo intrínseco para evitar recortar sus controles.
- `src-tauri/src/lib.rs`: separé la instalación de dependencias del arranque del servidor. La terminal distingue `installing`/`running`, puede detener ambos procesos, cuenta líneas de error, y no inicia la app si la instalación falla. Detecta solo URLs HTTP locales con puerto, comprueba disponibilidad y abre el navegador cuando el proyecto las anuncia.
- `src-tauri/src/lib.rs`: la consulta de estado devuelve fase, comando, detención y cantidad de errores para que la terminal muestre datos nativos y no valores fijos.
- `tests/tauri-action-parity.cjs`: cobertura estática de checkout remoto, resize del dock y detección ampliada; las comprobaciones existentes ahora toleran el formato Rustfmt.

#### Pendiente / incidencias
- El ciclo básico de instalación, detención, errores y apertura de URL local está implementado; aún no se probó con varios gestores/proyectos reales ni en una ventana Tauri abierta. La terminación de descendientes fuera de Windows puede requerir una estrategia de grupos de procesos equivalente a `taskkill /T`.
- Se añadió insignia nativa para no leídos (overlay Windows y badge count en otros escritorios) y verificación SHA-256 del instalador cuando GitHub publica el digest. El actualizador sigue siendo un flujo Tauri propio de comprobación/descarga/ejecución del instalador, no `electron-updater`; se debe probar la descarga y reemplazo de la app instalada.
- La operación Git y el resize del dock tienen rutas backend implementadas, pero no se probaron interactivamente; confirmar ramas con nombres anidados, monitores secundarios y cambios de tamaño en ventana.
- `cargo fmt` formateó `src-tauri/src/lib.rs` completo. No hay `.git` para obtener diff/revertir formato; la compilación y pruebas validan el contenido, pero no se pudo comparar textual con el estado previo.
- Persisten la advertencia de asignación inicial de `command` en Git y el aviso de chunk Vite >500 kB.

#### Verificación
- `npm test`: **60 pruebas aprobadas**.
- `npm run build`: aprobado (se mantiene aviso de chunk >500 kB).
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado con la advertencia indicada.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **6 pruebas aprobadas**, incluida validación de URLs locales permitidas/rechazadas.
- `node --check tests/tauri-action-parity.cjs`: aprobado.
- No se ejecutó `tauri:build` en esta iteración ni pruebas interactivas; no se declara equivalencia funcional a partir de compilación.

### Iteración — insignia nativa y verificación de instalador

#### Cambios
- `src-tauri/src/lib.rs`: `setUnreadCount` ahora limita la operación a la ventana principal y actualiza el título además del distintivo nativo: overlay SVG rasterizado con contador en Windows y `set_badge_count` en otras plataformas.
- `src-tauri/src/lib.rs` y `src-tauri/Cargo.toml`: al descargar una actualización, compara SHA-256 con el `digest` de GitHub si está disponible; elimina y rechaza el instalador si el digest no coincide. Calcula el hash mientras transmite el archivo a disco, sin cargar hasta 600 MB en memoria; conserva fallback para releases antiguos sin digest.
- `src-tauri/src/lib.rs` y `src/main.tsx`: minimizar y cerrar ventana principal/terminales auxiliares ahora activan la animación existente y esperan antes de aplicar la acción nativa; el cierre principal conserva confirmación de agentes activos. En macOS, `RunEvent::Reopen` restaura o reconstruye la ventana principal.
- `src-tauri/src/lib.rs`: pruebas para dimensiones del icono, hash válido/inválido y parsing seguro de URL local.
- `MIGRATION_LOG.md`: registra lo implementado y separa compilación de comprobaciones interactivas.

#### Pendiente / incidencias
- Verificar con una build instalada que el overlay se vea en la barra de tareas (Windows) y que el instalador realmente reemplace/actualice la app cerrada. No se ejecutó el descargador contra una release real ni se probó una actualización de extremo a extremo.
- El sistema operativo/plataforma puede ignorar `set_badge_count`; requiere validación en macOS/Linux además de Windows. La referencia del usuario actual es Windows.
- Las animaciones de minimizar/cierre y reactivación macOS ya tienen implementación; no fueron comprobadas visualmente ni compiladas para macOS en esta máquina. Sigue pendiente una instalación limpia. La actualización permanece como flujo Tauri de descarga/instalador, no como `electron-updater`.
- La advertencia Rust de asignación inicial no usada se eliminó. Persiste el aviso de chunk de Vite >500 kB.

#### Verificación
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado sin warnings.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **8 pruebas aprobadas**.
- `npm test`: **60 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs` aprobado; `npm run build` aprobado con aviso de chunk >500 kB.
- Una primera ejecución de la prueba estática de cierre falló por asumir Rust en una línea; se corrigió para aceptar el formato multilinea y volvió a pasar.
- `npm run tauri:build`: aprobado; generó `src-tauri/target/release/bundle/msi/TalkToPi_0.1.1_x64_en-US.msi` y `src-tauri/target/release/bundle/nsis/TalkToPi_0.1.1_x64-setup.exe`.
- No se probó interactivamente el distintivo ni el flujo de actualización.

### Iteración — corregir asignación de proyectos Tauri

#### Cambios
- `src-tauri/src/lib.rs`: corregí una discrepancia de flujo detectada al comparar con `electron/main.cjs`: el selector de carpeta ahora está en `prepareProjectAssignment`, devuelve la carpeta elegida y permite cancelar; `assignProject` ya no abre un segundo selector y consume la ruta confirmada por la interfaz.
- `src-tauri/src/lib.rs`: la asignación valida la carpeta, bloquea cambios mientras el agente está ocupado/en llamada o mientras el servidor/instalación sigue activo, respeta `allAgents`, actualiza comando de inicio detectado, limpia comando de instalación y renueva la sesión de chats heredados al cambiar de carpeta.
- `src-tauri/src/lib.rs`: añadí detección de comando reusable y prueba de regresión para scripts npm/pnpm y proyectos Go.
- `tests/tauri-action-parity.cjs`: comprueba que el selector retorne la ruta y que la asignación consuma proyecto, opción de todos los agentes y validaciones.

#### Incidencias, decisiones y pendiente
- La revisión encontró que la ruta elegida no llegaba al backend y que la rama Tauri abría un segundo diálogo; además, ignoraba `allAgents`. Se ajustó el flujo a la referencia Electron sin modificarla.
- La primera compilación Rust falló por una comparación `serde_json::Value`/`String`; se corrigió usando comparación con `&str`. La compilación posterior pasó.
- No existe `.git`, así que no se puede obtener un diff real ni ejecutar `git diff --check`; inspeccioné los bloques modificados y validé las rutas con pruebas. No se ejecutó una ventana interactiva para comprobar diálogo, asignación a todos o bloqueo de agentes ocupados.
- MSI/NSIS fueron regenerados tras la corrección; falta probar la asignación con la app instalada.

#### Verificación
- `npm test`: **61 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs`: aprobado.
- `npm run build`: aprobado (aviso existente de bundle principal >500 kB).
- `cargo fmt --manifest-path src-tauri/Cargo.toml`: aprobado.
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado sin warnings.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **9 pruebas aprobadas**, incluida detección de comandos.
- `npm run tauri:build`: aprobado; regeneró `src-tauri/target/release/bundle/msi/TalkToPi_0.1.1_x64_en-US.msi` y `src-tauri/target/release/bundle/nsis/TalkToPi_0.1.1_x64-setup.exe`.

### Iteración — endurecer la restauración de copias de seguridad

#### Cambios
- `src-tauri/src/lib.rs`: la importación ahora bloquea restauraciones durante una llamada o mientras hay agentes activos, y repite la comprobación antes de reemplazar el estado para evitar carreras durante los diálogos.
- `src-tauri/src/lib.rs`: normaliza copias compatibles con Electron: admite `groups` ausente, filtra chats/grupos inválidos, conserva valores por defecto, valida selección y evita reemplazar el estado en memoria antes de guardar con éxito.
- `src-tauri/src/lib.rs`: prueba unitaria para filtrado y normalización de copias.
- `tests/tauri-action-parity.cjs`: añade comprobación estática de las guardas y la normalización antes de guardar.

#### Pendiente / incidencias / decisiones
- La ruta no tuvo errores de compilación. No probé interactivamente el selector de archivo, confirmación, protección con agentes trabajando ni restauración de una copia real.
- No hay `.git`; no se pudo producir ni revisar un diff con Git. Inspeccioné manualmente el dispatch de importación y los helpers, además de ejecutar pruebas.
- No cambié Electron. Se conserva una restricción deliberada: las copias sin chats válidos se rechazan en vez de restaurar una app vacía.
- `npm run tauri:build` generó MSI/NSIS con estos cambios. Continúan el aviso de Vite por chunk >500 kB y el warning de Tauri por identificador terminado en `.app`.

#### Verificación
- `npm test`: **62 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs`: aprobado.
- `cargo fmt --manifest-path src-tauri/Cargo.toml`: aprobado.
- `cargo check --manifest-path src-tauri/Cargo.toml`: aprobado sin warnings.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`: **10 pruebas aprobadas**.
- `npm run tauri:build`: aprobado; MSI y NSIS regenerados en `src-tauri/target/release/bundle/`.
- No se ejecutaron pruebas manuales interactivas ni instalación limpia.

### Iteración — evitar fugas en las suscripciones del puente Tauri

#### Cambios
- `src/tauri-bridge.ts`: las suscripciones ahora comparten un registro por evento y se desuscriben correctamente si un componente se desmonta antes de que `tauriListen` termine. Esto evita dejar listeners vivos o duplicados durante el ciclo mount/unmount de `React.StrictMode`.
- `src/tauri-bridge.ts`: se limpian también los listeners cuya promesa de registro falla y se informa el error en consola.
- `tests/tauri-action-parity.cjs`: añadí una comprobación estática del ciclo tardío de limpieza.

#### Incidencias / decisiones / pendiente
- La primera compilación frontend mostró tres errores de TypeScript por narrowing dentro de callbacks asíncronos; se cambió el callback para capturar un registro constante y la build posterior pasó.
- La auditoría de acciones/eventos no detectó una acción funcional olvidada en ese repaso. La revisión de `src/main.tsx` confirmó que `React.StrictMode` activa el caso de desmontaje rápido.
- No existe `.git`; intenté `git diff --check` y Git reportó que el directorio no es un repositorio. Revisé manualmente los bloques modificados. No se hizo prueba visual interactiva de montaje/desmontaje.
- MSI/NSIS se regeneraron con el frontend actualizado. Siguen el warning de Vite por bundle >500 kB y el warning Tauri de identificador terminado en `.app`.

#### Verificación
- `npm test`: **63 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs`: aprobado.
- `npm run build`: aprobado tras corregir el error de tipos.
- `npm run tauri:build`: aprobado; MSI y NSIS regenerados en `src-tauri/target/release/bundle/`.
- No se repitieron las pruebas Rust en esta iteración, porque no se modificó Rust; la última ejecución quedó registrada arriba con **10 pruebas aprobadas**.

### Iteración — ventana de inicio, controles y animaciones

#### Cambios
- `src-tauri/tauri.conf.json`: la ventana principal inicia oculta para evitar mostrar el fondo negro mientras WebView2 termina de cargar.
- `index.html` y nuevo `src/boot.ts`: splash inmediato con controles cerrar/minimizar/maximizar funcionales, región arrastrable, animación inicial y espera de las fuentes necesarias antes de mostrar la ventana. Los controles tempranos usan el dispatcher existente y así el cierre conserva su flujo de confirmación.
- `index.html`: añadí preload de Paytone One y DM Sans para reducir el salto de fuente del splash; Vite reescribe las rutas a assets empaquetados.
- `src/WindowBar.tsx`: marqué la barra principal como región de arrastre Tauri, manteniendo los controles existentes.
- `src-tauri/src/lib.rs`, `src/main.tsx` y `src/animations.css`: maximizar y restaurar emiten/aplican una transición breve; minimizar/cerrar conservan sus animaciones. La escucha de animaciones se inicializa también en el módulo pequeño de arranque.
- `src-tauri/capabilities/default.json`: permiso `core:window:allow-show` para mostrar la ventana después del splash.
- `tests/tauri-action-parity.cjs`: prueba estática de ventana oculta, controles iniciales, precarga de fuentes, drag region y animación de maximizar.

#### Pendiente / incidencias / decisiones
- La pantalla negra inicial y la ausencia de controles durante el splash reportadas por el usuario se trataron ocultando la ventana nativa hasta que el splash y sus fuentes estén listos; no se eliminó el splash.
- `npm run build`/`tauri:build` validan rutas y permisos, pero no confirman el aspecto ni la interacción real. No se pudo verificar visualmente en una ventana instalada la aparición temprana, botones, drag, fuentes, maximizar ni minimizar/cerrar.
- No hay `.git`; la revisión de diff por Git y `git diff --check` no están disponibles. Se inspeccionaron manualmente `index.html`, boot module, configuración Tauri, barra, animaciones y dispatch.
- Persisten el aviso Vite de chunk principal >500 kB y el aviso Tauri de identificador terminado en `.app`.

#### Verificación
- `npm test`: **64 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs`: aprobado.
- `npm run build`: aprobado; las fuentes preload aparecen como assets con hash en `dist/index.html`.
- `cargo fmt --manifest-path src-tauri/Cargo.toml`, `cargo check --manifest-path src-tauri/Cargo.toml` y `cargo test --manifest-path src-tauri/Cargo.toml --lib`: aprobados; **10 pruebas Rust**.
- `npm run tauri:build`: aprobado; MSI y NSIS regenerados en `src-tauri/target/release/bundle/`.
- No se hizo prueba interactiva de GUI.

### Iteración — reparar compilación de desarrollo y separar historial Git

#### Cambios
- `src-tauri/src/lib.rs`: eliminé el uso huérfano de `commits` que impedía compilar `tauri:dev`. El estado Git sigue siendo ligero e incluye el último commit para que publicar en GitHub detecte repositorios ya inicializados.
- `src-tauri/src/lib.rs`: añadí la acción `gitHistory` para recuperar historial bajo demanda, manteniendo el contenido de historial sin ejecutar consultas pesadas en cada sondeo del estado.
- `src/GitSourcePanel.tsx`: el historial se carga aparte y de forma asíncrona; se actualiza tras operaciones que modifican commits o ramas.
- `src-tauri/src/lib.rs` y `tests/tauri-action-parity.cjs`: prueba del parser del commit actual y verificación estática de la carga separada del historial.

#### Incidencias / decisiones / pendiente
- El error reportado se debía a `commits.first()` que quedó después de eliminar la variable al cambiar la consulta Git. Se corrigió sin quitar la funcionalidad del historial ni perder el commit HEAD.
- En la primera ejecución, una nueva prueba estática de paridad apuntaba al archivo frontend equivocado y falló; se corrigió para examinar `src/GitSourcePanel.tsx` y la suite completa volvió a pasar.
- La respuesta rápida de estado/historial separado debería evitar que Git bloquee la primera carga del panel, pero no medí la mejora con un repositorio grande. La lentitud del IDE de archivos sigue sin investigarse ni optimizarse.
- No ejecuté la GUI de `npm run tauri:dev` ni confirmé visualmente que abre; sí comprobé la misma variante de compilación con Cargo (`--no-default-features`). No ejecuté `tauri:build` porque la solicitud inmediata era recuperar desarrollo.
- No hay `.git`: no es posible un diff verificable con Git. Inspeccioné a mano el bloque Git y la integración de historial.

#### Verificación
- `cargo check --no-default-features --manifest-path src-tauri/Cargo.toml`: aprobado; coincide con la compilación Cargo que mostró el error.
- `cargo test --no-default-features --manifest-path src-tauri/Cargo.toml --lib`: **11 pruebas aprobadas**.
- `npm test`: **65 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs`: aprobado.
- `npm run build`: aprobado. Persisten el aviso de bundle principal >500 kB y los warnings conocidos de Tauri para bundles.

### Siguiente paso recomendado
- Vuelve a ejecutar `npm run tauri:dev`; si aparece otro error de Rust, comparte el log completo. Verificar el panel Git con un repositorio grande y medir su carga; después diagnosticar por separado el IDE de archivos. La prueba visual de splash/controles continúa pendiente.

### Iteración — retirar las animaciones personalizadas de ventana

#### Cambios
- `index.html`, `src/boot.ts`, `src/main.tsx` y `src/animations.css`: quité las animaciones personalizadas de entrada, minimizar, cerrar y maximizar/restaurar, junto con sus clases/listeners.
- `src-tauri/src/lib.rs`: minimizar y maximizar/restaurar actúan inmediatamente, sin retraso; cerrar es inmediato si no hay agentes activos y mantiene la confirmación de seguridad cuando sí los hay. También se quitó el retraso de cierre de ventanas de terminal.
- Se conservaron los botones de cerrar, minimizar y maximizar tanto en el splash como en la barra principal, además del doble clic para maximizar/restaurar. Se conserva el splash y su carga de fuentes antes de mostrar la ventana; no se modificaron las animaciones internas de la interfaz.
- `tests/tauri-action-parity.cjs`: actualicé las comprobaciones para asegurar ausencia de animaciones de ventana y presencia de acciones nativas y controles.

#### Verificación / pendiente
- `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` y `cargo check --no-default-features --manifest-path src-tauri/Cargo.toml`: aprobados.
- `cargo test --no-default-features --manifest-path src-tauri/Cargo.toml --lib`: **11 pruebas aprobadas**.
- `npm test`: **65 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs` y `npm run build`: aprobados. Vite mantiene el aviso conocido de bundle principal >500 kB.
- No se hizo validación visual interactiva. `git diff --check` no está disponible porque la carpeta no contiene `.git`.

### Iteración — loader SVG centrado para el explorador de archivos

#### Cambios
- `src/FilesWorkspace.tsx`: reemplacé el aviso plano de carga por el texto “Cargando archivos” y un SVG de carpeta con órbita y destellos animados. El estado de carga ocupa el alto disponible del árbol y centra ambos elementos verticalmente; oculta temporalmente el listado anterior mientras actualiza.
- `src/files-workspace.css`: layout centrado y animaciones CSS del SVG, respetando `prefers-reduced-motion`.
- `tests/tauri-action-parity.cjs`: comprobación estática de estructura, centrado y animación del loader.

#### Verificación / pendiente
- `npm run build`: aprobado; continúa el aviso de Vite por el bundle principal >500 kB.
- `npm test`: **66 pruebas aprobadas**; la prueba específica del loader también pasó.
- No se pudo hacer revisión visual interactiva; `git diff --check` no está disponible porque el directorio no contiene `.git`.

### Ajuste — precargar el explorador y refinar el loader

- `src/FilesWorkspace.tsx`: ahora solicita el listado raíz tan pronto como están disponibles el chat y su proyecto, aunque el usuario aún no haya abierto Archivos. Al entrar, muestra el árbol ya resuelto; durante una actualización conserva los archivos visibles y solo muestra el loader si todavía no hay listado raíz.
- `src/files-workspace.css`: cambié el loader del sidebar para acercarlo a la referencia del usuario: isotipo más grande, discreto y centrado, con un rebote lavanda; movimiento reducido desactiva la animación.
- `tests/tauri-action-parity.cjs`: cubre precarga, conservación del árbol durante refresh, tamaño/animación del isotipo y movimiento reducido. Una versión inicial de la aserción estática tenía el orden/texto anterior; ajustada a la estructura final.
- `npm run build` pasó (persiste aviso del chunk principal >500 kB); `npm test`: **67 pruebas aprobadas**. Sin validación visual interactiva.

### Ajuste — reutilizar el loader del explorador en Git

- `src/GitSourcePanel.tsx`: el estado inicial de Git ahora reutiliza isotipo grande con rebote y estilo lavanda del loader de archivos; el texto inferior cambia a «Cargando repositorio…».
- `tests/tauri-action-parity.cjs`: cubre el loader dedicado de Git y actualiza la aserción anterior sobre el mensaje neutro.
- `npm run build` pasó (sigue el aviso de Vite por el bundle principal >500 kB); `npm test`: **68 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs` pasó. Sin comprobación visual interactiva.

### Ajuste — isotipo del espacio de archivos sin proyecto

- `src/FilesWorkspace.tsx`: la pantalla del editor que dice «Elige un proyecto para explorar archivos» ahora usa el isotipo SVG oficial, igual que el estado de editor sin archivo seleccionado, en vez del icono de carpeta.
- A petición del usuario, `.files-active .dm-sidebar > .files-empty` ahora ocupa con `flex:1` el alto disponible del sidebar y centra verticalmente «Sin proyecto asignado» y su descripción.
- `tests/tauri-action-parity.cjs`: aserciones para el isotipo y el centrado vertical. `npm run build` y las 14 pruebas de paridad pasaron; persiste el aviso del chunk principal de Vite >500 kB.

### Iteración — llamada a crear agente cuando la lista está vacía
- En `src/App.tsx`, si no hay chats/agentes, el botón de añadir mantiene la misma posición/dimensiones y usa `PortalTooltipButton` con «Crea un agente!» como tooltip compartido.
- A partir de la observación del usuario, corregí el primer diseño: el pulso dorado del `+` replica el anillo sutil de `.dm-update-button`, sin cambiar el layout. El símbolo `+` conserva su color original; quité el rótulo amarillo visible y el anillo respeta `prefers-reduced-motion`.
- Verificación: `npm run build` y `node --test tests/tauri-action-parity.cjs` pasaron (15 pruebas). Sigue pendiente validar visualmente en la app.

### Iteración — reducir espera y trabajo repetido del sidebar Git

#### Cambios
- `src/App.tsx`: adelanto la descarga del módulo Git al pasar el puntero por su botón o enfocarlo con teclado. Si el módulo aún no está listo, se ve un estado de carga en lugar de un sidebar vacío.
- `src-tauri/src/lib.rs`: las siete consultas de solo lectura que componen `gitStatus` se ejecutan concurrentemente; antes se lanzaban en serie. `gitPendingCount` ahora consulta solo `git status` y no vuelve a armar el estado Git completo cada 8 segundos.
- `src/GitSourcePanel.tsx`: evito consultas periódicas superpuestas y reduzco su frecuencia de 4 a 8 segundos; la consulta inicial y el botón de actualizar siguen funcionando.
- `src-tauri/src/lib.rs`: prueba del contador ligero que verifica que los renombres cuentan como un único cambio.
- `tests/tauri-action-parity.cjs`: verifica el precargado de módulo, el fallback visible, consultas concurrentes y el polling sin solapamiento.

#### Incidencias / verificación / pendiente
- Una prueba estática inicial delimitó mal el bloque del contador y detectó el `git_status` usado por otra acción; corregí el alcance de la prueba. La suite completa posterior pasó.
- `cargo fmt`, `cargo check --no-default-features` y `cargo test --no-default-features --lib`: aprobados; **12 pruebas Rust**.
- `npm test`: **67 pruebas aprobadas**; `node --check tests/tauri-action-parity.cjs` y `npm run build`: aprobados. Vite conserva el aviso del bundle principal >500 kB.
- La carpeta concreta del usuario no estuvo disponible para medir tiempos comparativos y no hice prueba interactiva; estos cambios atacan la serialización y llamadas redundantes observadas en el código, pero la mejora real debe confirmarse en su repositorio.

### Ajuste — usar el isotipo oficial en el loader del explorador

- Reemplacé el dibujo de carpeta por `src/assets/isotipo-pi-chat.svg`, tintado en lavanda con un brillo suave y pulso; se conserva el anillo giratorio. El isotipo queda centrado debajo de “Cargando archivos” y respeta movimiento reducido.
- `npm run build` y la prueba específica en `node --test tests/tauri-action-parity.cjs` pasaron. No hice comprobación visual interactiva.

### Ajuste — evitar skeleton de repositorio durante la detección

- `src/GitSourcePanel.tsx`: al esperar el primer resultado de Git, reemplacé los skeletons que simulaban un repositorio existente por el estado neutro «Comprobando repositorio…». Así no aparece por unos milisegundos el formulario de repositorio antes de mostrar la vista de inicialización cuando la carpeta no tiene Git.
- `src/git-panel.css`: centra el estado temporal de consulta.
- `tests/tauri-action-parity.cjs`: comprueba que el panel no renderiza skeletons mientras espera respuesta.
- `npm run build` y `npm test`: aprobados; **67 pruebas JS**. No hice una comprobación visual interactiva.

### Ajuste — igualar dimensiones iniciales de la ventana con Electron

- Al comparar `src-tauri/tauri.conf.json` con la referencia de solo lectura `electron/main.cjs`, confirmé una discrepancia: Tauri iniciaba en 1180 × 740 con mínimo 760 × 520, frente a 1320 × 760 y mínimo 760 × 560 en Electron.
- Actualicé la configuración Tauri para igualar las cuatro dimensiones. No modifiqué la referencia Electron.
- Al comparar las capturas, encontré una segunda causa que anulaba la configuración: el bloque `.setup` en `src-tauri/src/lib.rs` redimensionaba la ventana a 90% del área de trabajo, con máximo 1280 × 820 y mínimos 900 × 600. Eso explicaba que Rust apareciera más angosta y alta que Electron. Ahora limita el tamaño inicial a 1320 × 760 (respetando el espacio disponible) y los mínimos a 760 × 560; también alineé esos valores en la ventana reconstruida al reabrir en macOS.
- La primera ejecución de `npm run tauri:dev` falló: Rust no podía inferir el tipo de los literales usados con `.min()`. Se corrigió explícitamente a `f64` (`1320.0_f64` y `760.0_f64`). Luego `cargo check --no-default-features --manifest-path src-tauri/Cargo.toml` y `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` pasaron. `npm test`: **67 pruebas JS**. Pendiente volver a abrir `tauri:dev` y verificar visualmente tamaño inicial/límites; no se hizo build de instalador.

### Incidencia — enumeración de micrófonos con Python embebido

- El usuario reportó `ModuleNotFoundError: No module named 'audio_devices'` al consultar micrófonos. `python312._pth` del Python embebido aísla las rutas y no incluye necesariamente la carpeta del script.
- `whisper/devices.py` agrega explícitamente su carpeta a `sys.path` antes de importar `audio_devices.py`.
- `python -m py_compile whisper/devices.py whisper/audio_devices.py` pasó; además ejecuté el script con el Python embebido de `src-tauri/target/debug/runtime/python/python.exe` y enumeró correctamente dos micrófonos. Pendiente confirmar desde la UI Tauri.

### Configuración de voces — fijar Edge Neural
- En `src/App.tsx` quité el selector de motor de voz de Configuración → voces de agentes; quedan velocidad, volúmenes individuales y silencio global. La descripción ahora indica Edge Neural.
- En `src-tauri/src/lib.rs`, Edge Neural queda como motor predeterminado y al iniciar se migran los ajustes existentes a `edge`; las copias importadas también se normalizan a Edge. El valor inicial frontend coincide.
- Añadí prueba estática para la ausencia del selector y la migración.
- Verificación: `npm run build`, `npm test` (**76 pruebas**) y `cargo fmt --check` pasaron. La primera ejecución de `cargo check` coincidió con el build frontend y chocó por bloqueo de archivo Windows (`os error 32`); al repetirla en serie pasó.

### Detalles — placeholders skeleton sin agente seleccionado
- En `src/App.tsx`, cuando no hay agente ni grupo seleccionado, el panel Detalles conserva su título y muestra tarjetas skeleton en vez de datos de Pi vacíos o ficticios.
- `src/dm.css`: skeletons de perfil, actividad y proyecto con shimmer que respeta `prefers-reduced-motion`.
- `npm run build` y las 19 pruebas de paridad pasaron; falta validar visualmente el estado en la app.

### Dashboard — actualizar noticias al iniciar y priorizar las más recientes
- `src/DiscoveryDashboard.tsx`: la primera carga de Inicio solicita `refresh` para consultar fuentes actuales cada vez que se inicia la app, manteniendo recomendaciones locales si falla la consulta. Las tarjetas se ordenan por fecha de publicación descendente.
- `electron/discovery-feed.cjs`: ordena también el conjunto de fuentes por fecha antes de paginar, para que las páginas iniciales no dejen noticias recientes escondidas tras resultados antiguos más relevantes.
- Pruebas: agregué cobertura del orden cronológico del feed y del render de Inicio. `npm run build` pasó; `npm test` pasó con **74 pruebas**. No validé conexiones de fuentes reales ni el dashboard en ejecución.

### Ajuste — botón `+` del sidebar en estilo ghost
- A petición del usuario, el botón de añadir agente ya no muestra fondo morado en hover: conserva el fondo transparente y solo aclara el color del icono. Se aplica también cuando la lista está vacía.
- Tras la captura del usuario, ajusté el centrado del pulso: el anillo usa `inset:0` y márgenes automáticos dentro del botón, y solo escala desde su centro; ya no depende de la combinación translate/scale.
- Pruebas estáticas añadidas; `npm run build` y las 17 pruebas de paridad pasaron.

### Mejora — transición smooth de entrada y salida del sidebar Git
- `src/App.tsx`: al salir de Git, la vista se conserva hasta terminar la animación; se amplió la salida a 210 ms y se sincronizó el intercambio para que no corte el movimiento. La entrada dura 320 ms.
- `src/files-workspace.css`: transición lateral suave con desplazamiento y escala sutil además del fade; se respeta `prefers-reduced-motion`.
- `tests/tauri-action-parity.cjs`: validación estática de dirección, duración y movimiento reducido. `npm run build` y las pruebas pasaron; falta confirmar la sensación visual en ejecución.

### Corrección — evitar placeholders simultáneos en Git y Archivos
- La vista Git dentro del workspace de Archivos mostraba «Elige un proyecto» y, a la vez, el estado vacío «Sin proyecto asignado». El componente de archivos entrega ese segundo estado como hijo directo del sidebar, no como hijo de `.files-workspace`, así que el selector que debía ocultarlo no coincidía.
- `src/files-workspace.css`: el estado vacío directo del sidebar ahora también se oculta cuando Git está abierto dentro de la vista Archivos; así solo aparece el placeholder propio de Git.
- `tests/tauri-action-parity.cjs`: añadida aserción para esta exclusión. Pendiente validación visual interactiva.

### Corrección — ocultar el placeholder de archivos en el sidebar de agentes
- El componente de archivos devuelve un fragmento con `.files-empty` como hijo directo del sidebar; al faltar un proyecto, el selector CSS anterior solo lo ocultaba dentro de `.files-workspace`, por lo que «Sin proyecto asignado» y el icono de carpeta aparecían también en la vista Agentes.
- `src/files-workspace.css`: se oculta ese hijo del sidebar por defecto y se vuelve a mostrar únicamente en la vista Archivos.
- Verificación: `npm run build` y las 15 pruebas de paridad pasaron; pendiente confirmar visualmente en Tauri.

### Modelo predeterminado — seleccionar 6-luna
- Tras recibir el estado inicial, la app consulta en segundo plano los modelos disponibles. Si no existe una preferencia global guardada y Pi ofrece el ID `6-luna`, guarda su identificador completo `proveedor/6-luna` como modelo predeterminado. Se conserva cualquier preferencia explícita existente y el inicio no espera esta consulta.
- Se añadió una prueba de paridad para evitar que se pierda esta selección automática.

### Moonshine — idioma de transcripción ligado al idioma de la app
- Se eliminó el selector independiente de idioma en Ajustes → Moonshine. Dictado y llamadas usan ahora el idioma seleccionado en Ajustes → Idioma; la pantalla Moonshine lo indica, sin mantener una preferencia divergente.
- Se actualizó la descripción del ajuste de idioma para reflejar que controla también el reconocimiento de voz.
- Para el error de preparación, la instalación bajo demanda prepara `setuptools`, `wheel` y `packaging`, y usa `pip --no-build-isolation` con el entorno de construcción local, evitando que el backend aislado no encuentre `setuptools`.
- Verificación pendiente: compilar y probar instalación de voz en el equipo afectado; el último error `soundfile` puede ser consecuencia de que la instalación anterior se interrumpió antes de completar los requisitos.

### Explorador de archivos — skeletons para las filas del árbol
- Durante la primera carga de la raíz, el sidebar del explorador muestra filas skeleton con indentación e iconos simulados, en lugar de un loader central. Se mantiene «Cargando archivos…», y se respeta `prefers-reduced-motion`.
- El árbol real sigue apareciendo cuando la consulta termina; el editor conserva su isotipo de estado vacío.

### Chat — mejorar el texto del estado vacío
- El mensaje central sin agentes ahora dice «Crea un agente para empezar», más directo y natural.

### Chat — suavizar el streaming de respuestas
- `src/App.tsx`: agrupo eventos `assistant-stream` por frame de animación antes de actualizar React, concatenando deltas de un mismo frame para reducir renders y repintados abruptos; se conserva el seguimiento del scroll cuando el usuario está al final.
- `src/dm.css`: cambié el caret cuadrado parpadeante por un punto suave con halo y pulso discreto, más un brillo sutil en el avatar durante la respuesta; se respeta `prefers-reduced-motion`.
- Verificación: `npm run build` y `npm test` (**79 pruebas**) pasaron. Falta valorar la sensación del streaming en ejecución.

### Dock de llamadas y notificaciones — acercar al diseño Electron
- `src/CallDock.tsx` y `src/call-dock-native.css`: reconstruí el dock compacto/expandido con avatares solapados, estado de llamada y duración, controles circulares, separadores y transición de hover siguiendo `electron/call-dock.html`/`call-dock.js` (referencia solo lectura). Añadí tarjeta de notificación con avatar, nombre, texto y acceso al chat al recibir mensajes Pi.
- `src-tauri/src/lib.rs`: el payload incluye hora de inicio de llamada y permite cambiar dimensiones nativas para el dock comprimido/expandido.
- Verificación: `npm run build`, `npm test` (**79 pruebas**) y `cargo fmt --check` pasaron. `cargo check` aislado no pudo completarse porque el disco se quedó sin espacio (`os error 112`); falta build Tauri e inspección visual interactiva del dock/notificaciones.

### Botón Llamar — conservar acento violeta
- El nuevo enlace visual entre el color de perfil/acento y los controles hizo que `.dm-start` heredara un color mostaza de una preferencia guardada. Quité ese botón de la regla dinámica para recuperar el violeta definido originalmente en `src/dm.css`; el cambio de acento ya no altera el botón de llamada.

### Dock de consumo — quitar tooltip de RAM
- `src/App.tsx`: eliminé el atributo `title` de la tarjeta RAM para que no aparezca tooltip al pasar el cursor; el dato visible no cambia.

### Visor del chat — apilar sobre Ajustes
- `src/dm.css`: elevé el overlay del visor de imágenes/videos por encima del overlay de Ajustes; el menú contextual de copiar/guardar queda un nivel por encima del visor.
- Pendiente validar la interacción visual con Ajustes abierto.

### Perfil — avatar superpuesto y color de acento
- `src/App.tsx`: el perfil ahora presenta avatar circular superpuesto a la mitad inferior de un banner; el nombre editable queda a su derecha como texto sin borde, al estilo del nombre de grupo. Se conserva la carga/eliminación de foto. La paleta ahora etiqueta y configura el color de acento de la app, con morado `#7254c8` por defecto y persistencia en la preferencia existente.
- `src/multi-agent.css`: diseño del banner/avatar y uso de `--app-accent` en acentos de interfaz y controles.
- `npm run build` pasó. La apariencia y propagación visual del color requieren validación interactiva.

### Chat — skeletons de cabecera y compositor; creación directa de agentes
- Mientras llega el primer estado nativo y también cuando no hay agentes, la cabecera y el área inferior del chat muestran skeletons donde irían los datos del agente y el input. En estado vacío, ambos skeletons se muestran junto al mensaje central, sin simular un agente real.
- Se conserva el mensaje principal «Selecciona un agente para continuar» y el isotipo del estado vacío; se quita la indicación secundaria y se añade «Crear agente», que llama directamente a `newChat()`.
- Se actualizó la prueba de paridad para cubrir los skeletons y la acción de creación.
- Verificación: `npm run build` pasó; `npm test` pasó después de actualizar las expectativas del estado vacío.

### Ajuste — estado vacío del chat sin agentes
- Cuando el estado inicial ya está disponible y no hay agentes, `src/App.tsx` oculta el encabezado del chat (nombre y botones) y sustituye conversación/composer por un placeholder centrado con el isotipo y el mensaje «Selecciona un agente para continuar», indicando crear uno desde el `+` del sidebar.
- `src/dm.css` centra el placeholder y oculta los controles del chat en ese estado.
- `tests/tauri-action-parity.cjs`: nueva prueba estática del estado vacío y del encabezado oculto. `npm run build` y las 15 pruebas de paridad pasaron; continúa el aviso de Vite por el bundle principal >500 kB. Pendiente inspección visual interactiva.

### Moonshine — preparar backend de construcción de paquetes
- El instalador bajo demanda ahora instala primero `setuptools` y `wheel` en el directorio escribible de paquetes de la aplicación, antes de instalar `whisper/requirements.txt`. Esto corrige el error de Python embebido `Cannot import build backend setuptools.build_meta: No module named 'setuptools'` durante la preparación de Moonshine.
- No se adelanta la instalación al inicio de la aplicación: sigue siendo bajo demanda al pulsar «Preparar Moonshine Voice».
- Verificación: `cargo check --no-default-features --manifest-path src-tauri/Cargo.toml` pasó; falta ejecutar la preparación real en el equipo afectado y probar dictado.

### Voz y video — mostrar Ajustes sin esperar a enumerar dispositivos
- La apertura de Ajustes ya no espera a que termine la enumeración de micrófonos (que inicia Python embebido) ni la de salidas de audio; ambas tareas corren en paralelo mientras el diálogo se muestra.
- Las salidas aparecen en cuanto responde la primera enumeración del navegador. Si hace falta permiso para revelar nombres, esa solicitud y la segunda enumeración quedan en segundo plano, sin bloquear el selector ni el diálogo.
- Verificación: `npm run build` pasó. Falta comprobar en ejecución cuánto tardan los selectores en el equipo y que los nombres se refrescan al conceder permiso.

### Corrección — controles de ventana activos durante el splash de inicio
- Causa: los botones del splash invocaban `dispatch` de la aplicación antes de que la interfaz y su puente terminaran de inicializar; el recorrido podía quedarse esperando tareas/estado del arranque.
- `src/boot.ts`: los botones de cerrar, minimizar y maximizar ahora usan directamente la API nativa de ventana Tauri, independiente de la carga de React. Se conserva el cierre nativo interceptado para mostrar confirmación cuando corresponda.
- `src-tauri/capabilities/default.json`: se concedieron permisos explícitos para esas tres acciones.
- Prueba estática verifica las llamadas nativas. Falta validar interactuando durante el splash en Windows.

### Corrección — activar la salida smooth del sidebar Git en todos los recorridos
- Se encontró por qué seguía pareciendo instantáneo: la animación se aplicaba al alternar con el icono Git, pero los botones Inicio, Agentes y Archivos cambiaban de vista directamente, desmontando Git sin ejecutar su animación de salida.
- `src/App.tsx`: las salidas desde Git/Control de versiones ahora pasan por la transición antes de cambiar a Inicio, Agentes o Archivos; se mantiene también la entrada al alternar el icono Git.
- Pruebas estáticas verifican los recorridos. Falta validar visualmente en la app.

### Corrección — copiar imágenes remotas desde el visor del chat
- Causa localizada: `viewer_image_bytes` en Tauri rechazaba cualquier URL HTTP/HTTPS, aunque el visor permite abrir imágenes remotas; por eso «Copiar imagen» solo podía funcionar para data URLs y archivos locales.
- `src-tauri/src/lib.rs`: se añadió descarga HTTP(S) con timeout, límite de redirecciones, comprobación de tipo MIME y tamaño máximo de 20 MB, para entregar los bytes al portapapeles nativo.
- Prueba estática de regresión añadida. Pendiente confirmar copiar una imagen remota y una local desde la app en ejecución.

### Igualar márgenes de botones de desplazamiento
- `src/discovery-dashboard.css`: el botón «Volver arriba» quedó con 22 px a la derecha y abajo.
- `src/project-terminal.css`: el botón para ir al final de las terminales quedó con 18 px a la derecha y abajo.

### Corrección — instalación de Moonshine Voice en Python embebido (revisión tras persistir el error)
- El usuario confirmó que el fallo de `setuptools` persistía. La causa raíz adicional: `python312._pth` activa el modo aislado y hace que el Python embebido ignore `PYTHONPATH`; por ello, `setuptools` instalado con `pip --target` tampoco era visible para el backend legacy. La hipótesis anterior de confiar en el build isolation de pip no funcionó en este runtime.
- `runtime-assets/win/python/Lib/site-packages/sitecustomize.py`: añade `TALKTOPI_PYTHON_PACKAGES` a `sys.path` en el arranque de cada intérprete, incluidos los subprocesos de pip. `src-tauri/src/lib.rs` define esa variable; se restaura el bootstrap de `setuptools`, `wheel` y `packaging` y se usa `--no-build-isolation` para el backend Moonshine.
- Verificado directamente con el Python embebido: `sitecustomize` se importa incluso con `sys.flags.isolated == 1`, añade la carpeta de paquetes a `sys.path`, setuptools/wheel/packaging se importan y se pudo compilar el sdist de `docopt` (dependencia que provocaba el error de pip). `moonshine-voice 0.1.6` también se descargó como wheel compatible.
- `npm run build`, `npm test` (**79 pruebas**), `cargo fmt --check` y `cargo check` en un target Cargo aislado pasaron. Cargo en el target habitual dio `os error 32` del build script mientras otro proceso usaba sus archivos; no es un error de código.
- Aún falta reiniciar/recompilar la app Tauri y probar la instalación completa de requisitos y dictado. Las correcciones previas no alcanzaron este caso.

### Incidencia — Cargo se detiene por falta de espacio al archivar
- El log de `tauri dev` muestra `os error 112` al escribir `libtalktopi_lib.rlib`/`.lib`: el build falla por falta de espacio en C:, no por error de compilación del código.
- Eliminé el target aislado e incompleto `src-tauri/target/check-dock` creado durante esta sesión (362 MB). Después de limpiarlo, Windows reporta 3.46 GB libres; se puede reintentar `tauri dev`. El target `src-tauri/target/debug` ocupa alrededor de 18 GB.

### Tema global — aplicar el color de acento a toda la interfaz
- Convertí `--app-accent` en una pequeña paleta derivada (`soft`, `hover`, `border`, `light`) y añadí `src/accent-theme.css` para usarla en navegación y chats seleccionados, compositor, enlaces, menús de modelo, ajustes, explorador/editor, controles de Git y dashboard.
- El botón **Llamar** conserva su violeta original; también quedan intactos los colores semánticos de error/éxito/advertencia y colores específicos de agentes. El color de acento sigue guardándose en la preferencia del perfil y parte de morado por defecto.
- Se amplió la cobertura para superficies moradas de barras laterales y paneles: Git, Archivos, Discovery, detalles, menús, controles de perfil/accesibilidad, visor de imágenes, instalación de proyectos y dock. Se mantienen intactos el botón **Llamar**, las señales semánticas y los colores de identidad de agentes/perfil.
- Tras una revisión adicional, `src/accent-theme.css` también adapta el pulgar de los scrollbars overlay, los bordes y tarjetas del sidebar Detalles, los divisores/controles morados de Ajustes, los iconos de Git y las tarjetas violetas/fondo del Dashboard. «Resumen personal» y las cifras/tarjetas violetas usan el acento seleccionado; se preservan colores semánticos verdes y teal.
- Verificación: `npm run build` y `npm test` (**79 pruebas**) pasaron. Falta probar varios colores en Tauri y revisar el contraste visual; la compilación no acredita validación visual.

### Ajustes de perfil — abrir primero, bajar nombre y tomar color de la foto
- A petición posterior, bajé otros 6 px el campo del nombre (offset total 15 px respecto al avatar).
- El diálogo de ajustes abre siempre en Perfil, sin restaurar una pestaña anterior. Bajé ligeramente el campo del nombre para separarlo visualmente del avatar.
- El banner ahora obtiene un color dominante muestreado de la imagen de perfil procesada (canvas); al quitar la imagen vuelve al color de perfil/acento actual. El muestreo es local y no cambia la preferencia de acento.
- Verificación: `npm run build` y `npm test` (**79 pruebas**) pasaron. Pendiente comprobar el color y la posición visuales en Tauri.

### Sidebar Detalles — tarjeta de comandos compartidos por proyecto
- La tarjeta ahora se titula «COMANDOS PROYECTO» y muestra dos campos apilados, con el estilo de las tarjetas de Detalles: «COMANDO DE INICIO» y «COMANDO DEPENDENCIAS». Se quitó el borde del contenedor y la descripción anterior; el botón de IA permanece junto al título.
- Los comandos manuales y los obtenidos por IA se guardan en `<proyecto>/.talktopi/project-commands.json`. El archivo se consulta al iniciar la app y al asignar el proyecto; cambiar comandos actualiza a todos los agentes que comparten esa carpeta. La IA inspecciona el proyecto en solo lectura, devuelve ambos comandos en JSON y se conserva el valor existente si solo logra inferir uno.
- Al asignar un proyecto que todavía no tiene archivo, se conservan detecciones automáticas compatibles; no se crea el archivo hasta guardar manualmente o usar la IA. Se valida la ruta del archivo para rechazar symlinks.
- Añadí pruebas Rust para lectura/escritura/sincronización de comandos y validación de respuesta de IA. `cargo check --no-default-features` pasó y las 2 pruebas Rust nuevas pasaron. `npm run build` y `npm test` (79 pruebas) pasaron; falta validar la tarjeta y el flujo real de IA/manual en Tauri.

### Chat — autoscroll cercano y cierre de streaming más discreto
- `src/App.tsx`: amplié a 120 px el umbral de «cerca del final»; al enviar, y mientras llegan mensajes del agente, el chat acompaña hasta abajo solo si el usuario estaba dentro de ese margen. Si se alejó más, conserva su posición.
- Al terminar una respuesta, el mensaje Pi persistido ya no vuelve a disparar la animación de entrada, evitando el salto/parpadeo al reemplazar la vista de streaming. Añadí un cursor fino y tenue al final del texto mientras escribe.
- Verificación: `npm run build` y `npm test` (**79 pruebas**) pasaron. Pendiente validar visualmente en Tauri.

### Streaming — revelar texto con ritmo constante y quitar el punto final
- Tras el feedback de que el cambio anterior no se notaba, `StreamingReplies` ahora acumula el texto recibido y lo revela gradualmente en pulsos de 25 ms, ajustando el tamaño del pulso si se forma retraso. Se mantiene el seguimiento del scroll solo cuando el usuario está al final.
- `src/dm.css`: quité por completo el punto/caret morado y dejé solo una entrada breve y suave del mensaje, respetando `prefers-reduced-motion`.
- Verificación: `npm run build` y `npm test` (**79 pruebas**) pasaron. Falta evaluar el ritmo en ejecución real.

### Ajuste — velocidad predeterminada de voz
- `src/App.tsx`: el valor inicial de velocidad de voz ahora es 1.15× cuando no hay una preferencia guardada. Los ajustes explícitos existentes se conservan.

### Mejora — diálogo de confirmación al borrar agentes y grupos
- `src/multi-agent.css`: se refinó el diálogo con el acabado oscuro y bordes sutiles de Ajustes, jerarquía tipográfica más clara, más espacio, botones más cómodos, foco visible y estados hover/active suaves. Se aplica a confirmaciones de agentes y grupos.
- Falta validar visualmente en ejecución.

### Incidencia — cierre de ventana bloqueado

- El usuario reportó que al cerrar a veces Windows marca TalkToPi como «No responde». Encontré en el evento `Destroyed` trabajo síncrono de limpieza: `Child::wait()` y `taskkill.status()` podían bloquear el hilo de eventos de ventana.
- Moví la terminación/espera de procesos y el cierre del dock a un hilo de limpieza aparte para que no congelen el hilo de UI.
- `npm test`: **67 pruebas JS**. `cargo fmt` pasó. La primera comprobación de Cargo coincidió con un bloqueo de archivo durante la compilación y falló por `os error 32`; al repetirla después, `cargo check --no-default-features --manifest-path src-tauri/Cargo.toml` pasó. Pendiente prueba interactiva de cerrar con/sin agentes y procesos activos.

### Reversión — conservar los colores originales de la app
- A petición del usuario, dejé de aplicar el color elegido en Perfil al tema global y retiré `src/accent-theme.css`; se mantienen los colores originales de la interfaz. El selector sigue guardando el color de identidad del perfil y del banner.
- Pendiente verificar visualmente en Tauri que todos los paneles recuperen su paleta original.

### Explorador — skeletons sin proyecto asignado
- Reemplacé el mensaje «Sin proyecto asignado» del sidebar por una lista de skeletons redondeados que simulan filas de archivos; el editor conserva su guía para elegir un proyecto.
- A petición del usuario, el estado vacío conserva la fila de ruta con placeholder y separadores, además del botón de ajustes visible pero deshabilitado.
- Añadí aserciones para verificar el estado vacío y sus skeletons. `npm run build` y `npm test` (80 pruebas) pasaron; pendiente validar visualmente en Tauri.

### Interfaz — menú contextual nativo e isotipos arrastrables
- Añadí un listener global que cancela el menú contextual nativo del documento sin detener la propagación, para mantener activos los menús propios de la app.
- Marqué los isotipos de la cabecera, Dashboard, Explorador y Git como `draggable={false}` (la app ya evitaba el arrastre de imágenes en su raíz).
- Añadí cobertura de prueba para la supresión del menú y los atributos de los isotipos. `npm run build` y `npm test` (80 pruebas) pasaron.

### Cola de prompts — no bloquear agentes independientes
- El despachador local ya no usa un cerrojo global: ahora despacha en paralelo los prompts de conversaciones distintas si sus agentes están libres, y conserva el bloqueo por conversación para no enviar varios prompts simultáneos al mismo agente.
- Esto evita que una solicitud a Tania quede esperando solo porque Noa trabaja. Añadí una prueba estática que protege el despacho por conversación. `npm run build` y `npm test` (81 pruebas) pasaron.

### Loader de actividad — insignias de agente
- En `src/project-section-collapse.css` amplié 2 px las insignias de trabajando y el anillo de carga, con un trazo de 1,5 px y más espacio interior para centrarlo y suavizar sus bordes en los avatares normales y compactos.
- Añadí una aserción para sus dimensiones. `npm run build` y `npm test` (82 pruebas) pasaron; pendiente revisar a escala real en Tauri.

### Estado de agentes — corrección del marcador conectado
- La primera versión de Tauri usaba una ventana verde de 2 minutos calculada desde la última respuesta, aunque el proceso Pi de una ejecución ya se hubiera cerrado. Eso mostraba «conectado» sin proceso vivo; quedó corregido abajo y la prueba anterior del umbral ya no aplica.
- Tauri ahora deriva `connected` de los procesos Pi registrados y deja de inferirlo del historial. Al iniciar un prompt muestra «Conectando con Pi» hasta que aparece el proceso; después registra su actividad real.

### Ventana — esquinas redondeadas nativas en Windows
- Aclaración: inicialmente solo existía `border-radius` CSS; eso no recortaba el HWND como hacía Electron con `setShape`. Añadí el equivalente nativo con `CreateRoundRectRgn`/`SetWindowRgn`, radio de 12 px escalado por DPI, actualización al redimensionar/cambiar escala y eliminación de la región al maximizar/restaurar.
- La ventana usa `shadow: false` para quitar la sombra/contorno exterior. `cargo check`, `cargo fmt --check` y la prueba específica de paridad/configuración pasaron. Falta verificar el resultado visual en Windows 10 con un build actualizado.

### Terminal de proyectos — logs, arranque y controles de ventana
- Encontré que las ventanas terminal tienen etiquetas dinámicas (`project-terminal-{id}`), pero no estaban incluidas en `default.json`; por ello no recibían permisos/eventos nativos como `project-log`. Las añadí junto con las terminales de agentes.
- `ProjectTerminal` reconcilia estado/logs con el backend cada 5 s como respaldo y escucha eventos para actualizaciones inmediatas. Evita consultas solapadas y el botón distingue «Iniciar proyecto» de «Iniciar de nuevo». Bajé el sondeo desde 750 ms porque cada snapshot clona logs bajo el dispatcher compartido y podía competir con acciones del chat, especialmente en sesiones largas.
- La barra superior usa la API Tauri de la ventana actual para cerrar/minimizar/maximizar terminales, manteniendo el dispatcher Electron como fallback.
- `npm run build`, `npm test` (85 pruebas), `cargo check --no-default-features` y `cargo fmt --check` pasaron. Pendiente validar arranque y cierre interactivos en la app.

### Auditoría de agentes — conectando, trabajando y ausente
- Confirmé que el inicio del servidor del proyecto no deshabilita ni bloquea por diseño el chat: `canMessage` depende de que el agente tenga proyecto y las solicitudes Pi se ejecutan en `spawn_blocking`. No encontré una condición que haga que un servidor activo ponga a todos los agentes en busy.
- Corregí el marcador engañoso de «conectado»: ahora solo refleja un proceso Pi vivo. La interfaz distingue «Conectando con Pi» mientras se crea el proceso y conserva «Trabajando» durante la respuesta; al terminar, Tauri queda ausente porque su CLI actual se cierra después de cada prompt.
- **Decisión acordada con el usuario:** no portar el ciclo Pi RPC persistente de Electron. Se conserva Tauri en `--mode json -p` por ejecución, más ligero en memoria; el indicador «Disponible» se simula solo en la UI durante cinco minutos y después pasa a ausente. El backend sigue informando `connected` según procesos Pi reales.
- Falta reproducir el caso de que un proyecto esté corriendo y comprobar envío/respuesta en Tauri actualizado. La auditoría estática no demuestra que no exista un problema de recursos o de ejecución en esa máquina.

### Control del servidor — icono de detener y apertura de terminal
- El botón del dock cambiaba a un icono de terminal y su acción solo abría la terminal aunque el proceso seguía activo. Ahora muestra un cuadrado de detener, invoca `stopProjectServer` y aplica explícitamente al estado de React el snapshot de inicio/detención; el backend termina de reconciliar el estado al salir el proceso.
- Para no perder la acción previa, se conservó un botón de terminal independiente cuando existe una terminal del proyecto. Así se puede abrir la consola sin reutilizar el control de detener.
- El estado de ejecución sigue dependiendo de que el backend registre el proceso vivo; si el comando termina enseguida, el control vuelve correctamente a «Iniciar proyecto». También queda pendiente reproducir en Tauri la percepción de que la app deja de responder al abrir la terminal.
- `npm run build`: aprobado; `npm test`: 86 pruebas aprobadas; `node --test tests/tauri-action-parity.cjs`: 30 pruebas aprobadas. No se ha hecho validación interactiva; queda comprobar inicio, cambio a detener, cierre, reapertura de terminal y chat con servidor activo.

### Presencia visual de agentes y lectura de mensajes en voz alta
- Por decisión del usuario se mantiene el backend Pi por prompt, sin procesos persistentes. La UI conserva durante cinco minutos el estado «Disponible» después de que el agente termina; el tiempo se guarda localmente, se refresca el indicador y luego pasa a «Ausente». `connected` nativo continúa representando solo un proceso vivo.
- El menú contextual de mensajes ahora ofrece «Escuchar mensaje» con icono de parlante. Tauri sintetiza por Edge Neural usando la voz del agente autor (o la voz del agente de la conversación para mensajes del usuario); la reproducción respeta la velocidad, volumen y salida elegidos. Se puede detener reabriendo el menú del mensaje activo.
- Añadí pruebas estáticas para la ventana de disponibilidad, el control de estado real y la acción TTS. `npm run build`, `npm test` (88 pruebas), `cargo check --no-default-features` y `cargo fmt --check` pasaron. Pendiente validación interactiva de expiración a cinco minutos y síntesis/reproducción Edge Neural.

### Llamadas Tauri — primera auditoría de micrófono y diagnóstico
- La ruta de llamada y el dictado directo comparten `whisper/dictation_worker.py` y el mismo dispositivo PortAudio seleccionado; la llamada, además, pausa el worker durante el audio del agente y debe reanudarlo al completar la reproducción.
- Encontré que el lector de eventos de llamada ignoraba los avisos no fatales (`warning`) de Moonshine, a diferencia del dictado directo. Ahora publica el diagnóstico en la interfaz/log y espera la terminación del worker al abortarlo. El mosaico propio de la llamada muestra el estado real de preparación y errores en vez de dar por hecho que el micrófono ya está listo.
- `npm run build`, `npm test` (89 pruebas), `node --test tests/tauri-action-parity.cjs` (33 pruebas), `cargo check --no-default-features` y `cargo fmt --check` pasaron. **No está confirmado que la llamada esté arreglada:** falta probar interactivamente entrada de micrófono, respuesta hablada, mute/unmute, dock, botones y colgar; tampoco se reprodujo el congelamiento. La revisión estática no determina si se trata de un problema de dispositivo, pausa/reanudación, salida TTS o recursos del equipo.

### Precarga del historial antes de entrar a Agentes
- El dashboard es la vista inicial y el historial completo solo se pedía para el agente seleccionado o al pasar el cursor por una conversación. Por eso la lista podía aparecer antes que el historial, aunque los mensajes seguían en el estado nativo.
- Ahora, tras mostrar el dashboard y recibir la lista, se precargan en segundo plano historiales existentes de agentes y grupos, priorizando la conversación seleccionada y con un máximo de dos solicitudes simultáneas. Si alguien entra a una conversación antes de terminar, se muestra «Recuperando el historial guardado…» y un botón de reintento en caso de error, en vez de presentar una vista que parezca vacía o borrada.
- `npm run build` y `npm test` (90 pruebas) pasaron; `node --test tests/tauri-action-parity.cjs` (34 pruebas) también. No se ha validado visualmente ni medido con el volumen real de historiales; confirmar que la precarga termina antes de que Felipe entre a Agentes y que no penaliza el arranque del dashboard.

### Tarjeta «Comandos proyecto» — panel de Detalles
- La regla específica de esta tarjeta anulaba deliberadamente el fondo (`transparent`) y las esquinas (`border-radius: 0`), aunque las demás tarjetas usan fondo `#1a1a21` y radio de 8 px. Restauré esos dos criterios y alineé el padding horizontal con las tarjetas vecinas, manteniendo tipografía y campos existentes.
- Falta confirmar visualmente en el panel de Detalles que la tarjeta ahora se distingue y comparte el mismo formato con las tarjetas contiguas.

### Previsualización de mensajes en la lista de Agentes — paridad Electron
- Comparé `summaries()` y `groupSummaries()` en Electron con el estado de Tauri. La interfaz ya mostraba remitente y extracto, pero el estado nativo enviaba `lastMessage: ""` para cada agente, por lo que nunca aparecía la previsualización.
- Tauri ahora incluye en el estado el texto del último mensaje y su emisor para chats privados y grupos, con los mismos criterios de Electron (Tú, agente o llamada). El evento de mensaje también actualiza inmediatamente esa previsualización, sin esperar a una consulta de estado posterior.
- Agregué una prueba Rust del resumen para chats/grupos y una prueba estática de paridad. `cargo test --no-default-features` (16 pruebas), `npm run build`, `npm test` (91 pruebas) y `node --test tests/tauri-action-parity.cjs` (35 pruebas) pasaron. Falta validar visualmente el sidebar y los extractos de mensajes reales.

### Indicador de uso de contexto del chat — backend Tauri
- La barra bajo el compositor ya existía, pero el estado Tauri siempre enviaba `contextPercent: null`; por eso nunca mostraba el consumo real. Ahora el backend guarda el porcentaje con `input + cacheRead + cacheWrite` del mensaje final del asistente, dividido por la ventana de contexto del modelo.
- La ventana se obtiene de la tercera columna del inventario `pi --list-models`; se conserva en caché por `provider/model`. El porcentaje y el estado de compactación se incluyen en `talk:status`, y eventos `compaction_start`/`compaction_end` actualizan el indicador «Compactando contexto» y el contador persistido. Los chats/grupos sin datos de uso siguen mostrando `—` en lugar de inventar un porcentaje.
- Agregué prueba Rust para los sufijos de ventana (`k`/`M`). `cargo test --no-default-features --manifest-path src-tauri/Cargo.toml` (17 pruebas), `npm test` (91 pruebas) y `npm run build` pasaron; Vite mantiene el aviso conocido del bundle >500 kB. No se validó en una conversación Tauri real; falta confirmar que el formato instalado de `pi --list-models` tenga la ventana en la tercera columna y que porcentaje/compactación se actualicen visualmente tras un turno y una compactación.

### Thinking predeterminado — nivel medio
- Corregí el nivel predeterminado de razonamiento a `medium` para agentes nuevos y para chats existentes sin preferencia guardada; también lo aplican los fallbacks del backend (configuración, envío de prompts, llamadas) y del compositor. Se preservan los ajustes explícitos del usuario, incluido `off`.
- Añadí comprobaciones Rust de ambos casos: valor predeterminado medio y preferencia explícita conservada. `cargo test --no-default-features --manifest-path src-tauri/Cargo.toml` (17 pruebas) y `npm run build` pasaron; el aviso de bundle Vite >500 kB continúa. No se cambió ni se probó la preferencia de chats que ya tienen un nivel explícito guardado.

### Ajustes de perfil — selector de acento sin foto
- En `src/App.tsx`, oculté la sección «Color de acento» mientras hay una foto de perfil seleccionada. Al quitar la foto, el selector vuelve a aparecer; el color guardado no se borra ni se modifica.

### Carga de historiales al entrar a Agentes
- El precargado sigue comenzando en el dashboard con una pausa corta para no competir con el arranque; al entrar a Agentes, ahora arranca inmediatamente y eleva de dos a cuatro las solicitudes concurrentes, priorizando el chat seleccionado. Se mantiene la deduplicación de solicitudes en curso.
- Reemplacé el spinner central del historial pendiente por un skeleton animado de filas/avatar/texto, interpretando mal la referencia visual. El usuario aclaró que se refería al loader del isotipo TalkToPi con rebote del Explorador; revertí las filas y reutilicé directamente `files-tree-loading-art`/`files-tree-loader-bounce`. Se mantiene el texto de estado y el error conserva el botón de reintento.
- La precarga al entrar a Agentes sigue inmediata, con concurrencia de cuatro y prioridad para el chat seleccionado. Actualicé las aserciones estáticas para verificar la reutilización del loader con isotipo. `npm test` (92 pruebas) y `npm run build` pasaron; sigue el aviso conocido de Vite por el bundle principal >500 kB. Falta validación visual interactiva en Tauri.
- Ajusté `.dm-messages` para que, mientras el historial carga, sea contenedor flex de alto completo; así el loader queda centrado verticalmente, no solo dentro de la altura de su propio contenido. `node --test tests/tauri-action-parity.cjs` (36 pruebas) y `npm run build` pasaron; falta validación visual interactiva.

### Etiqueta de carpeta en Explorador — ruta Windows y tooltip
- `src/FilesWorkspace.tsx` dividía rutas solo por `/`; en Windows mostraba toda la ruta como si fuera el nombre de carpeta. Ahora extrae el nombre usando ambos separadores y elimina el prefijo de ruta extendida `\\?\`. Quité además el atributo `title` que mostraba la ruta completa al pasar el cursor.
- Agregué una prueba de regresión para el nombre de proyecto y el tooltip. `npm test` (92 pruebas) y `npm run build` pasaron; permanece el aviso conocido de Vite por el bundle principal >500 kB.

### Badges de estado ocupado — proporción cuadrada
- Tras comentarios del usuario, revertí el padding de 2 px y los desplazamientos ópticos que empeoraron visualmente ambos indicadores. A petición del usuario aumenté ahora el padding a 2 px y reduje el diámetro de los spinners (6 px en avatares, 5 px en el sidebar) para que el espacio adicional sí encoja el anillo. Sin offsets, manteniendo la proporción cuadrada y centrada.
- `node --test tests/tauri-action-parity.cjs` (36 pruebas) y `npm run build` pasaron; falta que el usuario confirme el aspecto visual en Tauri.

### Auditoría inicial de concurrencia — bloqueos entre tareas
- Hallazgo confirmado: `dispatch_inner` adquiere `AppState.data` antes del `match`; ramas que no liberan el guard mantienen el mutex durante trabajo sincrónico. En particular, `retryPrompt` esperaba la respuesta completa de `run_pi` reteniendo el lock. Ahora lo libera antes de lanzar Pi y lo vuelve a adquirir solo para guardar la respuesta; añadí prueba de regresión estática.
- También saqué el mutex global antes de `providerAuthStatus`, consultas de modelos, `codexPlanLimits`, recomendaciones, Git/GitHub, el sondeo Python de micrófonos, setup de Moonshine y descarga de avatares (hasta 25 s por solicitud). Liberé el lock en creación de ventanas, diálogos de selección/restauración/exportación y operaciones del visor; las descargas remotas no retienen el estado. En el Explorador, listar/leer/escribir archivos hace I/O tras liberar el lock. Prompt adjunto prepara/copía archivos antes de volver a adquirirlo.
- Detecté carga local de fondo: el monitor de recursos ejecutaba `sysinfo.refresh_all()` cada 2 s y el Explorador re-listaba todas las carpetas abiertas cada 3 s sin límite de concurrencia. Ahora recursos se consultan cada 10 s solo con panel expandido y ventana visible, evitando solapamientos; el árbol se sincroniza cada 10 s con máximo 3 lecturas simultáneas.
- La apertura de terminal ahora libera el mutex antes de crear la ventana; el sondeo se mantiene en 5 s como respaldo (eventos actualizan al instante). El sondeo anterior queda como posible factor, no causa demostrada.
- Persisten rutas por revisar: operaciones Git todavía no tienen timeout, algunas acciones de archivos (crear/renombrar/borrar/transferir/importar árbol) hacen I/O bajo el mutex y `save()` serializa/escribe el estado completo sincrónicamente. También faltan límites temporales para procesos CLI/Python y mediciones de contención.
- `node --test tests/tauri-action-parity.cjs` (38 pruebas), `cargo test --no-default-features --manifest-path src-tauri/Cargo.toml` (17 pruebas) y `npm run build` pasaron; queda el aviso conocido de bundle Vite >500 kB. Sin validación interactiva.
- Siguiente: instrumentar espera/retención del mutex; liberar las mutaciones de archivos restantes, poner límites/timeout a procesos externos y añadir prueba concurrente que demuestre que una tarea lenta no bloquea `status`/`prompt`.
