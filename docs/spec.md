# Especificación de Adapta Class

Qué se construye y con qué límites. Cómo está hecho: [plan.md](plan.md).

## Propósito

Ayudar al docente de primaria a convertir su material en práctica. Sube un
documento, revisa las preguntas que propone una IA y sus estudiantes las responden
jugando.

## Actores

- **Docente:** gestiona paralelos, preguntas, misiones y partidas en vivo.
- **Estudiante:** se une a un paralelo con un código, juega y consulta su progreso.
- **Administrador:** ve métricas globales.

## Glosario

| Término | Significado |
|---|---|
| Paralelo | Aula de un docente, con un código de acceso de 6 caracteres |
| Banco | Preguntas de un docente, comunes o de un paralelo |
| Misión | Meta con fecha límite y recompensa en XP |
| Sesión jugada | Sesión con tiempo acreditado o al menos una respuesta |
| Adapta-G | Partida en vivo con PIN, dirigida por el docente |

## Requisitos funcionales

1. El registro público crea solo estudiantes y nunca modifica cuentas existentes.
2. El docente genera preguntas desde un PDF, DOCX o TXT, o las escribe a mano.
   Las generadas se revisan antes de guardarse.
3. Una pregunta tiene cuatro opciones distintas y una sola correcta.
4. Reemplazar o eliminar preguntas conserva las respuestas de los estudiantes.
5. Los juegos usan las preguntas del tema más reciente del docente y del paralelo.
6. El docente asigna misiones de minutos, juegos distintos o respuestas correctas.
7. El estudiante gana XP por misiones, logros y racha diaria, y ve un ranking.
8. El docente ve el progreso por estudiante y el desempeño por tema.
9. El asistente responde primero desde la base de datos y, si hace falta, con IA.
10. En Adapta-G, el docente abre una sala y sus estudiantes responden en vivo.

## Reglas de gamificación

- **Misiones:** la recompensa la fija el docente, de 10 a 1000 XP (100 por defecto).
  Las respuestas correctas cuentan una vez por pregunta y día. Una misión vencida ya
  no avanza.
- **Tiempo:** cada aviso del juego acredita un minuto como máximo.
- **Racha:** entrar en días seguidos la aumenta; faltar un día la reinicia a 1. Da
  `10 + 5 × semanas completas` XP al día, hasta 50.
- **Niveles:** uno cada 1000 XP.
- **Ranking:** por XP y, si hay empate, por nombre. Cada estudiante ve solo el de su
  paralelo.
- **Avisos:** al asignarse y al completarse una misión.

| Logro | Condición | XP |
|---|---|---:|
| `FIRST_PLAY` | Primera sesión jugada | 50 |
| `FIRST_MISSION` | Primera misión completada | 50 |
| `STREAK_7` | Racha de 7 días | 75 |
| `PERFECT_GAME` | Sesión sin fallos, con 3 respuestas o más | 75 |
| `MARATHON` | Sesión de 20 minutos | 75 |
| `ANSWER_50` | 50 respuestas correctas | 100 |

## Requisitos no funcionales

- **Integridad:** el servidor decide aciertos, puntos, XP y tiempo jugado. Cada
  recompensa se paga una vez, aunque lleguen varias peticiones juntas.
- **Permisos:** cada recurso se comprueba por rol y por dueño. Ver
  [seguridad/permisos.md](seguridad/permisos.md).
- **Fallos:** nada se presenta como guardado si no lo está. Sin proveedor de IA,
  Redis o Pusher, el resto de la aplicación sigue funcionando.
- **Aulas:** los límites de intentos no bloquean a una escuela que comparte una IP.

## Criterios de aceptación

- `node scripts/verify.mjs` termina sin fallos.
- Un clon nuevo arranca siguiendo solo el README.
- Un estudiante nuevo puede registrarse, unirse a un paralelo, responder y
  completar una misión (`backend/test/journey.int-spec.ts`).
- Ninguna ruta queda fuera de la prueba de permisos
  (`backend/test/permissions.int-spec.ts`).

## Restricciones y fuera de alcance

- Se ejecuta en local, con una sola instancia del backend. No está desplegado.
- Dar de alta docentes desde la aplicación, recuperar contraseñas y verificar
  correos no están incluidos.
- Los límites conocidos están en el [README](../README.md#límites-conocidos).
