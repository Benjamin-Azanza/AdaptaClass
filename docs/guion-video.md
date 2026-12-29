# Guion del video (2 minutos)

## Antes de grabar

- Base recién creada con el seed y la aplicación en marcha (ver el README).
- `AI_API_KEY` en `.env` para los pasos marcados con **[IA]**.
- Un PDF llamado `fotosintesis.pdf` con este texto: "La fotosíntesis es el proceso
  con el que las plantas fabrican su alimento. Usan la luz del sol, el agua y el
  aire. Las hojas son verdes por la clorofila. Las plantas liberan oxígeno."
- Dos ventanas: la del docente y una privada para el estudiante.
- Contraseña de las dos cuentas: `Password123!`.

## Recorrido

| Tiempo | Pantalla | Acción | Dato | Frase |
|---|---|---|---|---|
| 0:00 | Inicio de sesión | Entrar con "Iniciar sesión" | `docente1@escuela.edu` | "Adapta Class convierte el material de clase en juegos." |
| 0:10 | Generador **[IA]** | Subir el PDF, elegir 5 preguntas, nivel Basico, tema y paralelo, "Generar" | tema `Ciencias`, paralelo `3ro A` | "El docente sube un documento y la IA propone preguntas." |
| 0:35 | Generador, Vista previa **[IA]** | Revisar una pregunta y "Guardar" | la pregunta sobre qué liberan las plantas | "Nada llega a los estudiantes sin que el docente lo revise." |
| 0:50 | Aula, `3ro A` | "Asignar misión", tipo "Preguntas correctas", meta y "Asignar misión" | meta `1` | "Después fija una meta con fecha límite y puntos." |
| 1:05 | Sesión del estudiante, Juegos | Abrir Tom, "Comenzar Juego" | `estudiante1@escuela.edu` | "El estudiante entra y juega con esas preguntas." |
| 1:20 | Tom | A los 12 segundos aparece una pregunta: responderla bien | la opción correcta | "El servidor corrige la respuesta y actualiza la misión." |
| 1:35 | Tom | "Salir" y mostrar el resultado | — | "Al salir ve lo que consiguió." |
| 1:45 | Docente: Aula | "Ver misiones", "Ver progreso por estudiante" | `Estudiante 1`: Completado | "El docente ve quién cumplió la meta." |
| 1:52 | Docente: Datos | Mostrar "Desempeño por tema" | tema `Ciencias` | "Y qué tema necesita refuerzo." |

## Sin clave de IA

Sustituye los dos pasos **[IA]** por "Añadir Preguntas Manuales", en la misma
pantalla: tema `Ciencias`, paralelo `3ro A`, pregunta "¿Qué gas liberan las
plantas?", opciones `Oxígeno` (correcta), `Humo`, `Vapor`, `Helio`, y "Guardar en
el Banco". La frase del paso cambia a: "El docente prepara sus preguntas".

## Qué se comprobó

El recorrido se probó contra la API en un clon nuevo, sin clave de IA: inicio de
sesión, pregunta manual, misión, respuesta del estudiante, progreso y datos del
docente. La generación desde el PDF no se probó, y ninguna pantalla se revisó en
un navegador: los nombres de botones salen del código. Ensaya una vez antes de
grabar.
