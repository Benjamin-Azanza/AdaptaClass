# Código y archivos de terceros

## Ejemplos de Phaser (código con licencia MIT)

Varios minijuegos se adaptaron de [phaserjs/examples](https://github.com/phaserjs/examples),
pasados a TypeScript y conectados a la aplicación. El porcentaje es la parte de
las líneas del ejemplo que aparece en este proyecto (comparado con el commit
`2053b03`).

| Carpeta en `frontend/src/features/games` | Líneas del ejemplo |
|---|---|
| `snowmen-attack-game` | 95 % |
| `bank-panic-game` | 91 % |
| `sliding-puzzle-game` | 90 % |
| `tom-game` | 90 % |
| `emoji-match-game` | 85 % |
| `avoid-germs-game` | 84 % |
| `card-memory-game` | 39 % |
| `breakout-game` | 38 % |
| `bomb-game` | 27 % |
| `stacker-game` | 24 % |

`tom-game`: juego creado por Francisco Pereira (Gammafp); pixel art de
@VeryEvilTomato.

El README de ese repositorio declara: "The code in this repo is MIT licensed. The
assets aren't." No incluye un archivo de licencia con el titular (su
`package.json` indica ISC, también permisiva); el texto
estándar de la licencia MIT es este:

> Copyright (c) los autores de phaserjs/examples
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of
> this software and associated documentation files (the "Software"), to deal in
> the Software without restriction, including without limitation the rights to
> use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
> the Software, and to permit persons to whom the Software is furnished to do so,
> subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Tutorial de Pirate Survival (código con licencia MIT)

`pirate-survival-game` parte de
[chongdashu/pirate-survival-beatemup](https://github.com/chongdashu/pirate-survival-beatemup).
`Skeleton.ts`, `BootScene.ts` y `GameScene.ts` conservan entre el 43 % y el 53 % de las
líneas de sus archivos de origen. Su README declara "MIT"; no incluye un archivo de
licencia con el titular. Se aplica el mismo texto de arriba.

## Imágenes, sonidos y fuentes

**La licencia MIT de arriba no los cubre.** Este proyecto no tiene permiso
documentado para redistribuirlos y no deben reutilizarse.

Archivos idénticos a los de `phaserjs/examples`:

| Carpeta | Archivos |
|---|---|
| `frontend/public/assets/audio` | 8 de 8 |
| `frontend/public/assets/fonts` | 1 de 1 |
| `frontend/public/assets/games/bank-panic` | 36 de 38 |
| `frontend/public/assets/games/bomb-game` | 6 de 10 |
| `frontend/public/assets/games/breakout` | 3 de 3 |
| `frontend/public/assets/games/card-memory-game` | 18 de 18 |
| `frontend/public/assets/games/emoji-match` | 13 de 13 |
| `frontend/public/assets/games/germs` | 27 de 30 |
| `frontend/public/assets/games/pirate-survival` | 7 de 26 |
| `frontend/public/assets/games/sliding-puzzle` | 13 de 13 |
| `frontend/public/assets/games/snowmen-attack` | 22 de 22 |
| `frontend/public/assets/games/tom` | 17 de 17 |
| `frontend/public/assets/skies` | 2 de 2 |

Otros orígenes:

- `assets/games/breakout`: su `license.txt` atribuye los archivos a kenney.nl. No
  se verificó la licencia del paquete.
- `assets/fonts/ttf/bebas.ttf`: fuente Bebas, de Ryoichi Tsunekawa. El archivo
  dice "All rights reserved".
- `assets/games/pirate-survival`: los fondos tienen credenciales de contenido que
  indican que se generaron con un modelo de imágenes de OpenAI. Los personajes
  de `lobit/` vienen de ese tutorial (12 de 12 archivos idénticos) y se exportaron
  con Spriterrific.
- `assets/games/pirate-survival/sounds` y el resto de archivos que no aparecen
  arriba: origen no documentado.
