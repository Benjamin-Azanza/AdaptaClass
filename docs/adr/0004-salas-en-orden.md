# 4. Las salas se procesan en orden dentro de una instancia

Estado: aceptada. Registrada el 28-12-2026.

## Contexto

Cada sala en vivo se lee, se cambia y se guarda completa. Dos respuestas
simultáneas podían pisarse.

## Decisión

Una cola por sala, en el proceso de la API, aplica los cambios de uno en uno
(`inRoom` en `backend/src/adapta-g/adapta-g.service.ts`).

## Alternativas descartadas

- **Bloqueo en Redis:** exige manejar caducidad, reintentos y procesos caídos.
  El proyecto se ejecuta con una sola instancia y Redis es opcional.

## Consecuencias

Con varias instancias del backend la cola no protege. Antes de escalar habría que
usar un bloqueo o una operación atómica en Redis.
