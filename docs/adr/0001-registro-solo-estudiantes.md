# 1. El registro público solo crea estudiantes

Estado: aceptada. Registrada el 28-12-2026.

## Contexto

Cualquiera podía elegir ser docente al registrarse. Un docente ve datos de
estudiantes y gestiona el banco de preguntas.

## Decisión

Se quitó esa opción. El registro público solo crea estudiantes y las cuentas de
docente salen del seed local.

## Alternativas descartadas

- **Lista de cédulas autorizadas:** obliga a guardar un dato personal.
- **Código de invitación:** añade algo que gestionar y puede filtrarse.

## Consecuencias

El riesgo desaparece de raíz, pero la aplicación no permite dar de alta
docentes. En producción haría falta una invitación individual o una aprobación.
