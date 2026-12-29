# Adapta Class

Aplicación web para docentes y estudiantes de primaria. Ataca un problema
concreto: convertir el material de clase en práctica lleva tiempo. El docente
sube un documento, revisa las preguntas que propone una IA y sus estudiantes las
responden jugando.

## Estado

Proyecto académico entregado. No está desplegado. No se ha comprobado que se
haya usado después de la entrega.

## Qué hace

1. **Del PDF a las preguntas:** el docente sube un PDF, DOCX o TXT, la IA propone
   preguntas de cuatro opciones y el docente las corrige antes de guardarlas.
   También puede escribirlas a mano.
2. **Misiones:** el docente fija una meta (minutos, juegos distintos o respuestas
   correctas), una fecha límite y los puntos que vale.
3. **Juegos:** once minijuegos usan las preguntas del tema más reciente. Hay
   logros, racha diaria, ranking y partidas en vivo (Adapta-G).
4. **Asistente:** contesta desde la base de datos lo exacto (puntos, misiones) y
   usa el modelo de IA para lo demás.

## Arquitectura

```mermaid
flowchart LR
  N[Navegador: React y Phaser] -->|HTTP con cookie y CSRF| A[API: NestJS]
  A --> P[(PostgreSQL)]
  A -.->|opcional| R[(Redis)]
  A --> I[Proveedor de IA]
  A --> S[Pusher]
  S -.->|avisos en vivo| N
```

Un monolito modular: el navegador muestra y el servidor decide permisos, aciertos,
puntos y tiempo. Redis y los servicios externos son opcionales. Requisitos en
[docs/spec.md](docs/spec.md), diseño en [docs/plan.md](docs/plan.md) y permisos por ruta
en [docs/seguridad/permisos.md](docs/seguridad/permisos.md).

## Decisiones

- [El registro público solo crea estudiantes](docs/adr/0001-registro-solo-estudiantes.md)
- [Las respuestas se corrigen en el servidor](docs/adr/0002-respuestas-en-el-servidor.md)
- [Las preguntas se archivan en lugar de borrarse](docs/adr/0003-preguntas-archivadas.md)
- [Las salas se procesan en orden dentro de una instancia](docs/adr/0004-salas-en-orden.md)

## Cómo se usa la IA dentro del producto

- **Se valida lo que devuelve.** Las preguntas mal formadas se descartan y el docente
  revisa el resto antes de guardarlas.
- **El asistente responde primero desde la base de datos** y consulta el modelo solo
  cuando hace falta.
- **Hay límites de uso** por docente y por estudiante.
- **Si el proveedor falla o no hay clave,** la aplicación sigue funcionando y avisa.

Detalle y valores en [docs/plan.md](docs/plan.md#asistente).

## Cómo ejecutarlo y probarlo

Necesitas Node 22 o posterior y Docker, con los puertos 3000, 5173 y 5432 libres.

```bash
cp .env.example .env
npm install
docker compose up -d --wait
cd backend
npx prisma migrate deploy
npx prisma db seed
npm run start:dev
```

En otra terminal:

```bash
cd frontend
npm run dev
```

La aplicación queda en http://localhost:5173. El seed crea cuentas de prueba con
la contraseña `Password123!`, por ejemplo `docente1@escuela.edu` y
`estudiante1@escuela.edu`. Son públicas: solo para uso local.

Opcional, en `.env` (ver [.env.example](.env.example)):

- `AI_API_KEY`: generar preguntas y usar el modelo en el asistente.
- `PUSHER_*` y `VITE_PUSHER_*`: partidas en vivo. Crea una app de Channels en
  Pusher y copia sus cuatro valores; las variables `VITE_` repiten key y cluster.
- `REDIS_URL`: un Redis propio. `docker compose` no levanta uno.

`node scripts/verify.mjs` instala, revisa lint y tipos, compila y ejecuta las
pruebas con una base desechable en Docker.

## Mi rol

Proyecto de aprendizaje-servicio en un equipo de 4. Fui el desarrollador
principal del backend.

## Cómo usé la IA para programarlo

[Benjamin: completar]

1. ¿Para qué tareas usaste IA y con qué herramientas?
2. ¿Qué revisaste o corregiste tú de lo que propuso, y cómo lo comprobaste?
3. ¿Qué salió mal al usarla y qué harías distinto?

## Límites conocidos

- El navegador recibe las respuestas correctas de los minijuegos: un estudiante
  con conocimientos técnicos puede verlas.
- La cola de las salas en vivo funciona con una sola instancia del backend.
- 49 archivos de juegos no tienen revisión de tipos.
- Las imágenes, sonidos y fuentes no tienen licencia libre.
- No hay forma de dar de alta docentes desde la aplicación; salen del seed.
- Una pestaña abierta en un juego suma tiempo aunque nadie juegue.
- El panel del docente y el asistente cuentan también las sesiones sin actividad.
- En una sala, si falla el guardado y el docente avanza antes del reintento, la
  respuesta queda registrada sin puntos.
- El minijuego de Adapta-G no avisa si no puede cargar sus preguntas.
- Sin Redis, los límites de uso se cuentan en memoria; si Redis falla, dejan pasar.
- El frontend no tiene pruebas automáticas.
- No se han probado con servicios reales Pusher, Redis ni el proveedor de IA en
  la última revisión. En un navegador solo se recorrió el flujo principal, y el
  flujo de integración continua no se ha ejecutado en GitHub.

## Código y archivos de terceros

Varios minijuegos se adaptaron de los ejemplos de Phaser (código MIT). Las
imágenes, sonidos y fuentes no tienen licencia libre. Ver
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
