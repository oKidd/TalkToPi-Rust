# TalkToPi

> **Chats privados y llamadas de voz con agentes Pi, directamente en tus proyectos.**
>
> Aplicación de escritorio: cada chat ejecuta Pi en modo RPC dentro de su carpeta de proyecto, con el modelo y las credenciales que ya tengas configurados en Pi. **Sin Groq.**

![Plataforma: Windows x64](https://img.shields.io/badge/plataforma-Windows%20x64-0078D4?style=for-the-badge&logo=windows&logoColor=white)
![Agentes: Pi RPC](https://img.shields.io/badge/agentes-Pi%20RPC-6C5CE7?style=for-the-badge)
![Voz: Moonshine Voice](https://img.shields.io/badge/voz-Moonshine%20Voice-00A884?style=for-the-badge)

---

## ✨ Qué puedes hacer

| 💬 Chats | 👥 Grupos | 🎙️ Llamadas | 🗂️ Proyectos |
|:--|:--|:--|:--|
| Conversa en privado con cada agente, incluso fuera de una llamada. | Invita a varios agentes y dirige los mensajes con menciones. | Habla con transcripción local y escucha las respuestas por turnos. | Asigna una carpeta de trabajo independiente a cada agente. |

## 📚 Contenido

- [Puesta en marcha](#-puesta-en-marcha)
- [Chats y sesiones](#-chats-y-sesiones)
- [Llamadas y voz](#-llamadas-y-voz)
- [Copias de seguridad y configuración inicial](#-copias-de-seguridad-y-configuración-inicial)
- [Requisitos y notas](#-requisitos-y-notas)

---

## 🚀 Puesta en marcha

### Requisitos para desarrollo

- **Node.js 22.19 o superior**
- **Python 3.10–3.12** y **Git**, si quieres probar voz y Control de versiones en desarrollo
- Pi CLI, incluido como dependencia

> [!TIP]
> En desarrollo puedes indicar otras ubicaciones con `PI_EXE_PATH` y `TALKTOPI_PYTHON`.

### Instalar y ejecutar

```sh
npm install
python -m venv .venv
.venv/Scripts/python -m pip install -r whisper/requirements.txt
npm run electron:dev
```

### Comandos útiles

| Comando | Resultado |
|:--|:--|
| `npm run build` | Verifica TypeScript y genera la interfaz. |
| `npm run dist:win` | Prepara los componentes y crea el instalador Windows NSIS en `release/`. |

La compilación del instalador requiere conexión a internet, pero no necesitas tener Python ni Git instalados en el equipo de compilación: se preparan un Python portátil con las dependencias de voz y un Git portátil. El instalador incluye Pi y no requiere que quien lo instale configure esas herramientas por separado.

---

## 💬 Chats y sesiones

- Pulsa **+** junto a «Mensajes directos» para agregar un agente con nombre y perfil de voz propios. Cada contacto tiene su **ID de sesión Pi**, su carpeta de proyecto y su chat personal. Puedes escribirle sin iniciar una llamada.
- Los chats personales, grupos, mensajes, IDs y opciones de audio se guardan en `chats.json`, dentro del directorio de datos de TalkToPi de Electron. Los archivos de sesión Pi nuevos se guardan en `sessions/`. Cada grupo conserva un **ID de sesión por agente**, separado de su chat personal. No borres esa carpeta si quieres conservar las sesiones. En «Detalles» puedes consultar los IDs.
- Puedes cambiar la carpeta de un agente desde **Proyecto de…**, incluso si ya tiene mensajes. Primero sal de su llamada y espera a que termine de responder. Se conservan el historial visible y, en sesiones nuevas, el ID de sesión Pi; TalkToPi reinicia los procesos de Pi en la nueva carpeta.
- En un grupo, abre **Proyectos del grupo → Detalles** para elegir la carpeta de cada agente por separado. El chat inicial heredado (`talktopi-primary`) es una excepción: cambiarle la carpeta crea una nueva sesión Pi, aunque conserva los mensajes visibles.

> [!CAUTION]
> La carpeta del chat es el directorio de trabajo de Pi, **no un sandbox**. Los agentes pueden ejecutar herramientas y modificar archivos, y Pi hereda los permisos de Windows de TalkToPi. La autorización para comandos potencialmente destructivos y escrituras fuera del proyecto no sustituye un sandbox del sistema. Ejecuta TalkToPi como usuario normal y verifica las acciones.

---

## 🎙️ Llamadas y voz

### Durante una llamada

Puedes iniciar una llamada desde cualquier chat. Mientras Pi y Moonshine Voice cargan aparece «Llamando…» y suena el tono; cuando están listos, se detiene el tono, suena el efecto de entrada y saluda el agente. Puedes cancelar la llamada. Al colgar suena el efecto de salida.

Al **invitar un segundo agente** se crea un grupo independiente de los chats personales. Puedes seguir usando el grupo por texto después de colgar y volver a llamarlo desde su chat. Los mosaicos muestran solo a los participantes reales; sacar a alguien de la llamada no elimina el grupo ni sus historiales. La llamada ofrece vista ampliada y vista con chat debajo.

### Dirigir mensajes a los agentes

En el chat grupal, `@Luna` dirige el mensaje a Luna. Para nombres numerados usa `@Luna-2`; en «Detalles» puedes pulsar una mención para insertarla. Varias menciones solicitan respuesta de varios agentes. Sin `@`, responde el mosaico seleccionado o el primer agente del grupo.

Todos los mensajes y respuestas quedan guardados en el grupo. Cuando llega su siguiente turno, cada agente recibe el historial compartido que todavía no ha visto. **Los agentes no mencionados no generan llamadas al modelo**, lo que ahorra tokens. En un chat personal, los mensajes solo se envían a su agente y no se muestran los del grupo.

### Hablar con el micrófono

> **Toca un mosaico para dirigirle la voz.** También puedes empezar diciendo «Luna, …» u «Oye Luna, …».

Moonshine Voice transcribe y TalkToPi inserta automáticamente `@Luna` en el mensaje visible del grupo. Cada Pi recibe una instrucción de identidad con el nombre permanente de su chat. Si varios agentes responden, sus voces se reproducen por turnos.

La transcripción de llamadas se procesa localmente con Moonshine Voice y el idioma elegido en los ajustes. Si Moonshine no admite ese idioma, TalkToPi avisa y usa español. El micrófono se pausa mientras un participante trabaja o habla para evitar eco. La detección inicial de voz usa un umbral de energía, así que el ruido ambiente puede causar falsos positivos.

En **Dispositivos de audio** puedes elegir micrófono y salida; la salida se usa tanto para sonidos como para voces.

### Memoria y procesos

Los procesos Pi inactivos se cierran tras 2 minutos (sin interrumpir agentes ocupados, llamadas, solicitudes pendientes ni aprobaciones). El worker local de Kokoro se descarga tras 30 segundos sin solicitudes; Moonshine se detiene al terminar la llamada o el dictado. Al salir, TalkToPi espera el cierre de sus procesos hijos y fuerza la terminación de los que no respondan, incluidos los árboles de procesos de servidores de proyecto. Los servidores siguen activos mientras la app está abierta, hasta detenerlos o salir.

Los tiempos se pueden ajustar al iniciar la app con `TALKTOPI_PI_IDLE_TIMEOUT_MS` y `TALKTOPI_TTS_IDLE_TIMEOUT_MS` (milisegundos; valores admitidos desde 10 segundos hasta 30 minutos). En Windows el panel intenta sumar el *working set* de Electron, sus procesos hijos y los procesos cuya línea de comandos apunta a la carpeta de la app o a proyectos configurados, siguiendo PID y árboles; la muestra se actualiza como máximo cada 15 segundos y excluye el propio escáner. Las líneas de comandos se usan solo localmente para asociar procesos y no se muestran ni se guardan. Si la consulta no está disponible o no puede verificar los PID principales, muestra solo la RAM de Electron y lo indica. No impone un límite global que pueda interrumpir trabajo activo. Puedes desactivar la consulta con `TALKTOPI_DISABLE_PROCESS_TREE_SCAN=1`.

### Voces y síntesis

Cada chat conserva el nombre, la voz española y el pitch asignados al crearlo. Se distribuyen primero las **8 voces Edge Neural** distintas; después se reutilizan con variaciones suaves de tono (**0,96×, 0,98×, 1×, 1,02× y 1,04×**). No se repiten entre chats nuevos ni la pareja voz+pitch ni la pareja acento+pitch; cuando se agotan las combinaciones, se muestra un aviso.

También puedes cambiar el motor a Google gTTS, que ofrece variantes de acento, no voces de actores diferentes. El texto hablado se envía al servicio online elegido para sintetizar el audio. Se reproducen hasta **450 caracteres** de cada respuesta; el texto completo permanece en el chat.

---

## 💾 Copias de seguridad y configuración inicial

En el primer inicio aparece una guía para conectar un proveedor, preparar voz y transcripción, y elegir un proyecto. Las credenciales del proveedor se administran en Pi y permanecen en este dispositivo.

En **Configuración → Datos y copias** puedes exportar chats y grupos a JSON o restaurarlos. Antes de restaurar, TalkToPi guarda automáticamente una copia de los datos actuales.

---

## ℹ️ Requisitos y notas

- La distribución actual del instalador está configurada para **Windows x64**. Incluye Python, las dependencias de voz y Git portátil; no hace falta instalar esas herramientas ni tener permisos de administrador.
- Moonshine Voice descarga el modelo español la primera vez que se usa; ese primer inicio requiere internet y espacio en disco. Los pesos españoles se distribuyen bajo una licencia comunitaria no comercial: revisa sus condiciones antes de redistribuirlos.
- Las voces Edge y Google también requieren conexión. Para conversar necesitas, además, una cuenta de proveedor configurada en Pi.
- Iniciar un proyecto puede requerir herramientas propias de desarrollo —por ejemplo, Node, Cargo o Go— que TalkToPi no instala.
