# CLAUDE.md - Adapta Class

Guía para quien trabaje en este repositorio, persona o agente. Si algo aquí
contradice el código, manda el código: corrige este archivo.

## Qué es

Aplicación web para aulas de primaria. El docente sube material, una IA propone
preguntas y los estudiantes las responden en minijuegos, con misiones, logros,
ranking, un asistente (Adapti) y partidas en vivo (Adapta-G).

- `backend/`: NestJS 11, Prisma 7 (`@prisma/adapter-pg`), PostgreSQL, Redis opcional.
- `frontend/`: React 19, Vite, Tailwind 4, Zustand, Phaser 4. No es Next.js.
- IA: cualquier API compatible con OpenAI (Groq por defecto). Tiempo real: Pusher,
  llamado por su API REST desde `backend/src/pusher`.
- Un solo `.env` en la raíz, a partir de `.env.example`.
- Permisos por ruta: `docs/permisos.md`.

## Comandos

```bash
node scripts/verify.mjs                  # todo; necesita Docker
docker compose up -d --wait              # base de desarrollo
cd backend && npm run start:dev          # API; también lint, typecheck, test
docker compose --profile test up -d --wait db-test
cd backend && npm run test:integration   # usa solo la base desechable
cd frontend && npm run dev               # también lint, typecheck, build
cd backend && npx prisma migrate deploy  # migraciones pendientes
```

`prisma migrate dev` es interactivo: en un entorno sin terminal, escribe el SQL en
`backend/prisma/migrations/<fecha>_<nombre>/migration.sql` y usa `migrate deploy`.

## Reglas al editar

- Mira `git status` antes. No reviertas cambios ajenos ni edites migraciones aplicadas.
- El servidor decide puntos, aciertos, XP y tiempo jugado. No aceptes esos valores
  del cliente. Una sesión cuenta como jugada según `PLAYED_SESSION`.
- Toda consulta que ofrezca preguntas incluye `ACTIVE_QUESTION`: las archivadas
  solo guardan el historial (`backend/src/questions/question-rules.ts`).
- Los juegos sirven el tema de la pregunta más reciente del docente y paralelo.
- `Mission.xp_reward` es la recompensa; no la escribas fija.
- Los días se calculan en hora de Ecuador con `schoolDay`, no con `setHours`.
- Una ruta nueva va en `backend/test/permissions.int-spec.ts` y en `docs/permisos.md`.
- Una variable de entorno nueva va en la validación de `app.module.ts` y en `.env.example`.
- Estilo visual neobrutalista: bordes gruesos y sombras duras; sin degradados ni vidrio.

Juegos:

- `useGameSession` maneja sesión, avisos de tiempo y salida. Las escenas emiten
  `game:answer`, `game:complete` y `game:quit`.
- D-pad y botones usan `onTouchStart` y `onMouseDown` con `preventDefault`, no
  Pointer Events: iOS cancela el puntero. Las escenas leen `virtualGamepad`.
- En `create()` usa `this.game.getTime()` y reinicia el estado: Phaser reutiliza la escena.
- Las claves de `localStorage` llevan el `user.id`.
- Las escenas antiguas tienen `@ts-nocheck`; prueba el juego que toques.

## Seguridad

- Sesión: JWT en cookie `access_token` httpOnly y CSRF de doble envío
  (`X-CSRF-Token`). No uses `Authorization: Bearer` ni guardes el token en el navegador.
- El registro público solo crea estudiantes.
- No leas ni muestres valores de `.env`. Las pruebas usan datos ficticios y una base desechable.

## Reglas de Seguridad Obligatorias

El código cita estas reglas por número.

1. Todo texto de un usuario que entre en un prompt pasa por `sanitizeForPrompt`.
2. Al convertir entradas en objetos, usa `Object.create(null)` o bloquea
   `__proto__`, `constructor` y `prototype`.
3. Todo `Map` o caché en memoria tiene un máximo y purga lo expirado.
4. En los controladores usa `AuthenticatedRequest`, no `any`.
5. `/api/auth/*` responde con `Cache-Control: no-store`.
6. No construyas expresiones regulares con texto del usuario sin escaparlo, ni
   uses cuantificadores anidados.
7. No apagues las reglas `security/*`; un falso positivo se suprime en su línea y se explica.
8. Las cabeceras de seguridad están en `backend/src/common/security/headers.ts`.

## Chatbot

`POST /chat/ask` recibe `{ message, currentPath? }` (`backend/src/chat`).

1. Limpia el mensaje y rechaza los que parecen inyección.
2. `intent-router.ts` contesta desde la base lo inequívoco (XP, conteos, quién es
   el docente), sin gastar tokens. No añadas intents para preguntas abiertas.
3. Si el paralelo tiene `chatbot_llm_enabled` (activo por defecto), consulta el
   modelo con el contexto de `chat-context.builder.ts`, que va en el mensaje de sistema.

- Límites: 20 peticiones por minuto en la ruta y 3 por estudiante hacia el modelo.
- No guardes en la caché compartida respuestas que usen datos del estudiante.
- La caché del contexto dura 30 s, con 500 entradas como máximo.
- Desde el chatbot usa `getMyMissionsReadOnly`; `getMyMissions` recalcula y escribe.

## Adapta-G

Las salas viven en Redis, o en memoria sin `REDIS_URL`. Los cambios de una sala se
hacen en orden dentro de una sola instancia (`inRoom`). La respuesta se guarda
antes que la sala; si Redis falla, la API responde 503.
