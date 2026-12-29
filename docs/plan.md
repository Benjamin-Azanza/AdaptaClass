# Plan técnico y arquitectura

Cómo está construido Adapta Class. Requisitos: [spec.md](spec.md). Motivos de cada
decisión: [adr/](adr/). Si algo aquí contradice el código, manda el código y se
corrige este archivo.

## Stack

- **Backend:** NestJS 11, Prisma 7 con `@prisma/adapter-pg`, PostgreSQL 15.
- **Frontend:** React 19, Vite, Tailwind 4, Zustand y Phaser 4.
- **Opcionales:** Redis, Pusher (por su API REST) y un proveedor de IA compatible
  con OpenAI, Groq por defecto.
- **Pruebas:** Jest y Supertest contra un PostgreSQL desechable en Docker.

## Arquitectura

Monolito modular: un módulo de NestJS por dominio en `backend/src`.

| Capa | Responsabilidad |
|---|---|
| Controlador | Ruta, guardas, DTO y llamada al servicio. Sin Prisma ni reglas |
| DTO | Valida y limita toda entrada |
| Servicio | Casos de uso, propiedad de los recursos y transacciones |
| `common/` | Límites de uso, seguridad y utilidades compartidas |

Sin repositorios sobre Prisma, CQRS ni interfaces con una sola implementación:
añadirían capas que este proyecto no necesita.

En el frontend, cada dominio vive en `src/features`. `useGameSession` maneja
sesión, avisos de tiempo y salida; las escenas de Phaser solo emiten `game:answer`,
`game:complete` y `game:quit`.

## Modelo de datos

- `User` tiene un perfil `Student` o `Teacher`.
- `Paralelo` pertenece a un docente y agrupa estudiantes, misiones y preguntas.
- `QuestionSource` es el material subido; `Question`, cada pregunta del banco.
- `GameSession` acumula tiempo y contadores; `QuestionAttempt` guarda cada respuesta.
- `Mission` y `StudentMissionProgress` llevan metas y avance.
- `Achievement` y `StudentAchievement` llevan los logros.

## Reglas de diseño

- El identificador del usuario sale de la sesión, nunca del cuerpo de la petición.
- El servidor calcula puntos, aciertos, XP y tiempo. No se aceptan del cliente.
- Toda consulta que ofrezca o cuente preguntas incluye `ACTIVE_QUESTION`.
- Una sesión cuenta como jugada según `PLAYED_SESSION`.
- Las escrituras que deben ocurrir juntas van en una transacción. Las recompensas
  usan una restricción única o una actualización condicionada.
- Los días se calculan en hora de Ecuador con `schoolDay`.
- `Mission.xp_reward` es la recompensa; no se escribe fija.
- Los juegos sirven solo el tema activo, el de la pregunta más reciente del docente y
  paralelo (`resolveActiveTema`). El banco y las métricas muestran todos.
- `current_value` y `minutos_jugados` son `Decimal`: se convierten con `Number()` antes
  de responder.
- Una ruta nueva se añade a `permissions.int-spec.ts` y a `seguridad/permisos.md`.
- Una variable de entorno nueva se valida en `app.module.ts` y se explica en
  `.env.example`.

### Juegos

- Los controles táctiles usan `onTouchStart` y `onMouseDown` con `preventDefault`,
  no Pointer Events: iOS cancela el puntero.
- El D-pad escribe `virtualGamepad`, que las escenas leen directamente. No toca
  `virtualJoystick`, que es del stick: mezclarlos duplica el movimiento.
- En `create()` se usa `this.game.getTime()`, porque `this.time.now` empieza en 0, y se
  reinicia el estado, porque Phaser reutiliza la escena.
- Al salir, `useGameSession` envía el tiempo pendiente antes de navegar. Sin actividad,
  el estudiante vuelve al catálogo y no a la pantalla de resultados.
- Las claves de `localStorage` llevan el `user.id`.
- Las escenas antiguas tienen `@ts-nocheck`: hay que probar a mano la que se toque.

## Seguridad

- Sesión con JWT en una cookie `httpOnly` y CSRF de doble envío. No se acepta
  `Authorization: Bearer` ni se guarda el token en el navegador.
- Permisos por ruta: [seguridad/permisos.md](seguridad/permisos.md).
- Los nombres, títulos y descripciones que entran en el contexto del asistente
  pasan por `sanitizeForPrompt`. El mensaje del estudiante y el documento del
  docente no: son texto no confiable, y se valida lo que devuelve el modelo.
- Al convertir entradas en objetos se usa `Object.create(null)` o se bloquean
  `__proto__`, `constructor` y `prototype`.
- Toda caché en memoria tiene un máximo y purga lo caducado.
- No se crean expresiones regulares con texto del usuario sin escaparlo.
- Un falso positivo de `security/*` se suprime en su línea y se explica.

## Asistente

`POST /chat/ask` recibe `{ message, currentPath? }` (`backend/src/chat`).

1. Limpia el mensaje y rechaza los que parecen inyección.
2. `intent-router.ts` contesta desde la base lo inequívoco, sin gastar tokens.
3. Si el paralelo lo permite, consulta el modelo con el contexto de
   `chat-context.builder.ts`.

- Los intents cubren solo datos exactos: XP, conteos, quién es el docente. Las preguntas
  abiertas deben llegar al modelo.
- El contexto va en el mensaje de sistema e incluye paralelo, materiales recientes,
  juego en pantalla, precisión y las 3 misiones más cercanas a completarse.
- Si una parte del contexto falla, las demás siguen.
- Las respuestas con datos del estudiante no van a la caché compartida.
- Usa `getMyMissionsReadOnly`, porque `getMyMissions` recalcula y escribe.

## Generación de preguntas

- Acepta archivos de hasta 10 MB, usa las primeras 4000 palabras y pide hasta 30
  preguntas.
- Descarta las que no tengan texto, cuatro opciones distintas y una respuesta válida.
- Reutiliza el resultado reciente del mismo material.
- Espera 35 segundos por intento, con dos reintentos.

## Límites de uso

| Acción | Límite |
|---|---|
| Registro e inicio de sesión | 10 por cuenta e IP y 200 por IP cada 15 min |
| Unirse a un paralelo | 10 por estudiante cada 15 min |
| Generar preguntas | 5 por docente y minuto |
| Asistente | 20 por minuto; 3 por estudiante hacia el modelo |

Sin Redis se cuentan en memoria. Si Redis falla, dejan pasar.

## Adapta-G

Las salas viven en Redis, o en memoria sin `REDIS_URL`. Los cambios de una sala se
hacen en orden dentro de una sola instancia (`inRoom`). La respuesta se guarda antes
que la sala: si la sala falla, la API responde 503 y el reintento encuentra la
respuesta ya registrada.
