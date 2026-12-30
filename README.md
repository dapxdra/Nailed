# Nailed

Juego de salto de plataformas.

## Desarrollo

Requisitos: Node 24 y pnpm (la versión exacta está en `package.json`).

```sh
pnpm install
pnpm exec playwright install chromium webkit # solo para los tests en navegador
pnpm dev
```

`pnpm dev` muestra una dirección local y otra de red. Para jugar desde el celular, abre la de red
estando en la misma Wi-Fi.

| Comando                   | Qué hace                                                      |
| ------------------------- | ------------------------------------------------------------- |
| `pnpm typecheck`          | Comprueba los tipos                                           |
| `pnpm lint`               | Ejecuta ESLint                                                |
| `pnpm format`             | Da formato con Prettier                                       |
| `pnpm test`               | Tests en Node, Chromium y WebKit                              |
| `pnpm build`              | Compila el juego en `apps/game/dist`                          |
| `pnpm record-golden-runs` | Regraba las partidas de referencia tras subir `RULES_VERSION` |

## Estructura

- `packages/core`: simulación determinista, sin Phaser ni navegador. El balance está en
  `packages/core/src/balance.ts`.
- `apps/game`: el juego con Phaser y Vite.
