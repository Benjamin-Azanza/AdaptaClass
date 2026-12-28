# Adapta Class

## Cómo ejecutarlo

Necesitas Node 22 o posterior y Docker.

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
la contraseña `Password123!` (por ejemplo `docente1@escuela.edu`, docente, y
`estudiante1@escuela.edu`). Son públicas: solo para uso local.

`node scripts/verify.mjs` ejecuta lint, tipos, compilación y pruebas.

## Código y archivos de terceros

Varios minijuegos se adaptaron de los ejemplos de Phaser (código MIT). Las
imágenes, sonidos y fuentes no tienen licencia libre. Ver
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
