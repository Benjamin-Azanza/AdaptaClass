# Permisos de la API

Todas las rutas llevan el prefijo `/api`. La sesión es una cookie httpOnly y toda
petición que modifica datos exige además el token CSRF (salvo registro e inicio
de sesión).

Las pruebas están en `backend/test/permissions.int-spec.ts`. Comprueba para cada
ruta que sin sesión responde 401 y con un rol no permitido 403, y falla si
aparece una ruta que no está en su lista.

## Rutas

"Dueño" indica qué se comprueba además del rol. "Sesión" significa que el usuario
sale de la cookie, nunca del cuerpo de la petición.

| Ruta | Rol | Recurso | Dueño | Prueba específica |
|---|---|---|---|---|
| POST `/auth/register` | público | cuenta | solo crea estudiantes | `auth.int-spec` |
| POST `/auth/login` | público | sesión | contraseña; límite de intentos | `auth`, `throttling` |
| POST `/auth/logout` | público | sesión | borra las cookies propias | — |
| GET `/auth/me` | cualquiera | cuenta | sesión | sin sesión |
| GET `/games` | cualquiera | catálogo | el conteo sale del banco de su docente | `questions` |
| GET `/games/:id/questions` | cualquiera | preguntas | banco de su docente y paralelo | `questions` |
| GET `/achievements/my` | estudiante | logros | sesión | rol |
| GET `/adapta-g/:pin` | docente, estudiante | sala | docente dueño o jugador | salas |
| POST `/adapta-g/pusher-auth` | docente, estudiante | canal | docente dueño o jugador | salas |
| POST `/adapta-g/create` | docente | sala | solo usa sus preguntas | salas |
| POST `/adapta-g/:pin/join` | estudiante | sala | alumno del docente (y del paralelo) | salas |
| POST `/adapta-g/:pin/start-minigame` | docente | sala | docente dueño | salas |
| POST `/adapta-g/:pin/start-question` | docente | sala | docente dueño | salas |
| POST `/adapta-g/:pin/minigame-tick` | estudiante | sala | jugador | salas |
| POST `/adapta-g/:pin/answer` | estudiante | sala | jugador | salas |
| POST `/ai/generate-questions` | docente | material | paralelo propio | `questions` |
| POST `/ai/save-questions` | docente | banco | material y paralelo propios | `questions` |
| GET `/chat/config` | estudiante | chatbot | sesión | rol |
| POST `/chat/ask` | estudiante | chatbot | sesión | rol |
| GET `/dashboard/teacher` | docente | métricas | paralelo propio | dueño |
| GET `/dashboard/admin` | admin | métricas globales | — | rol |
| POST `/game-sessions` | estudiante | sesión de juego | sesión | rol |
| GET `/game-sessions/:id` | estudiante | sesión de juego | propia | dueño |
| POST `/game-sessions/:id/heartbeat` | estudiante | sesión de juego | propia | dueño |
| POST `/game-sessions/:id/attempt` | estudiante | respuesta | sesión propia y pregunta de su aula | dueño |
| POST `/missions` | docente | misión | paralelo propio | dueño |
| GET `/missions/my` | estudiante | misiones | sesión | rol |
| GET `/missions` | docente | misiones | solo las creadas por él | rol |
| GET `/missions/:id/progress` | docente | misión | creador o dueño del paralelo | dueño |
| DELETE `/missions/:id` | docente | misión | creador o dueño del paralelo | dueño |
| GET `/notifications/pending` | estudiante | avisos | sesión | rol |
| PATCH `/notifications/:id/read` | estudiante | aviso | propio | dueño |
| POST `/paralelos` | docente | paralelo | sesión | rol |
| POST `/paralelos/join` | estudiante | paralelo | requiere el código; límite de intentos | rol, `integrity` |
| POST `/paralelos/leave` | estudiante | paralelo | sesión | rol |
| GET `/paralelos` | docente | paralelos | solo los propios | sin contraseñas |
| GET `/paralelos/:id` | docente | paralelo | propio | dueño |
| GET `/paralelos/:id/ranking` | docente, estudiante | ranking | dueño o miembro | dueño |
| PATCH `/paralelos/:id/rotate-code` | docente | código | propio | dueño |
| GET y PATCH `/paralelos/:id/chatbot-config` | docente | chatbot | propio | dueño |
| GET `/question-sources`, `/temas`, `/questions` | docente | banco | solo lo propio | `questions` |
| PATCH y DELETE `/questions/:id` | docente | pregunta | propia | dueño, `questions` |

## Límites conocidos

- El navegador recibe las respuestas correctas de los minijuegos, en
  `/games/:id/questions` y en la sala, para mostrar al momento si se acertó. Un
  estudiante puede leerlas. Los puntos, las misiones y las estadísticas los
  calcula el servidor.
- Los jugadores de una sala ven el nombre y el puntaje de los demás.
