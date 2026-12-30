# 2. Las respuestas se corrigen en el servidor

Estado: aceptada. Registrada el 28-12-2026.

## Contexto

El navegador decía si una respuesta era correcta y el servidor lo aceptaba.
Cualquiera podía enviar aciertos falsos y ganar puntos.

## Decisión

El navegador envía la opción elegida y el servidor la compara con la guardada.

## Alternativas descartadas

- **Confiar en el cliente y limitar los puntos:** reduce el abuso, no lo evita.

## Consecuencias

Los minijuegos todavía reciben la respuesta correcta para mostrar el resultado al
instante. Un estudiante con conocimientos técnicos podría verla. No es un sistema
a prueba de trampas.
