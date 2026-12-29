# 3. Las preguntas se archivan en lugar de borrarse

Estado: aceptada. Registrada el 28-12-2026.

## Contexto

Las respuestas de los estudiantes dependen de su pregunta y se borran en cascada
con ella. Si un docente reemplazaba su material, se perdía el historial y
cambiaba el progreso.

## Decisión

La pregunta se marca como archivada: deja de ofrecerse y su historial se
conserva.

## Alternativas descartadas

- **Borrar y aceptar la pérdida.**
- **Copiar la pregunta dentro de cada respuesta:** duplica datos.

## Consecuencias

Toda consulta que ofrezca o cuente preguntas debe excluir las archivadas
(`ACTIVE_QUESTION` en `backend/src/questions/question-rules.ts`), y la tabla
crece con el tiempo.
