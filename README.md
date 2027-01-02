# Nailed

Juego de salto de plataformas.

## Desarrollo

Requisitos: Node 24, pnpm (la versión exacta está en `package.json`) y Docker para los tests de la API.

```sh
pnpm install
pnpm exec playwright install chromium webkit # solo para los tests en navegador
pnpm dev
```

`pnpm dev` muestra una dirección local y otra de red. Para jugar desde el celular, abre la de red
estando en la misma Wi-Fi.

`pnpm dev` también inicia la API. Para usarla, copia `.env.example` a `.env.local` y rellénalo con la
rama de desarrollo de Neon. Sin él, el juego funciona igual, pero sin conexión.

| Comando                   | Qué hace                                                      |
| ------------------------- | ------------------------------------------------------------- |
| `pnpm typecheck`          | Comprueba los tipos                                           |
| `pnpm lint`               | Ejecuta ESLint                                                |
| `pnpm format`             | Da formato con Prettier                                       |
| `pnpm test`               | Todos los tests. Antes: `docker compose up -d --wait`         |
| `pnpm test:api`           | Inicia la base de datos local y ejecuta los tests de la API   |
| `pnpm build`              | Compila el juego en `apps/game/dist`                          |
| `pnpm icons`              | Vuelve a dibujar todos los iconos desde `design/icons/source` |
| `pnpm record-golden-runs` | Regraba las partidas de referencia tras subir `RULES_VERSION` |

## Estructura

- `packages/core`: simulación determinista, sin Phaser ni navegador. El balance está en
  `packages/core/src/balance.ts`.
- `packages/contracts`: lo que se dicen el juego y la API, validado con Zod.
- `apps/api`: la API con Hono, Drizzle y Postgres. Es lo único que se conecta a la base de datos.
- `apps/game`: el juego con Phaser y Vite.
  - `src/config/skins` y `src/config/landscapes`: personajes y paisajes, solo como datos. Para añadir
    uno, crea su archivo e inclúyelo en el `index.ts` de su carpeta. Nunca cambian las reglas.
  - `src/config/texts`: todos los textos, con un archivo por idioma.
  - `src/online`: cuenta, partidas del servidor y envíos pendientes. El juego nunca espera por él.
  - `src/platform`: lo que cambia entre la web, Steam y los teléfonos.

El juego guarda el récord, el personaje, las misiones y los ajustes en el navegador. Las partidas con opciones del
panel de debug no cuentan para el récord.

## Clasificación

El servidor da la semilla de cada partida y el juego la pide por adelantado. Al terminar, el juego
envía las entradas y el servidor repite la partida con las mismas reglas: el puntaje que vale es el
suyo. Cada partida se usa una sola vez, vence a las 3 horas, pertenece a un jugador y no puede durar
menos que en tiempo real. Las entradas se borran a los 7 días, salvo las del top 100 y las de los retos.

- **Infinito:** una semilla nueva en cada partida. Cuenta para las tablas global y semanal.
- **Reto diario:** la misma semilla para todos, que cambia a las 00:00 UTC y sale de la fecha y de
  `API_SECRET`. Si cambias `API_SECRET`, también cambia la semilla de ese día. Tiene su propia tabla y
  necesita conexión. Una partida que acaba después de medianoche cuenta para el día en que empezó.
- **Reta a un amigo:** el enlace `/?challenge=código` abre las mismas plataformas con el fantasma de la
  partida original. Vence a los 30 días y no cuenta para ninguna tabla. Las partidas del reto diario no
  se pueden compartir así, porque el fantasma enseñaría a jugar la semilla de hoy.

El fantasma y el jugador avanzan plataforma a plataforma: los dos salen a la vez de cada una y el
fantasma espera en la siguiente (`apps/game/src/online/GhostRun.ts`).

**Límite conocido:** esto impide inventar puntajes, pero no detiene a un programa que juegue bien, en
tiempo real y con entradas válidas. La plataforma la dice el juego, así que solo sirve para filtrar.

Si cambian las reglas, sube `RULES_VERSION`, copia las anteriores y añádelas en
`apps/api/src/rules.ts`: cada versión tiene su propia tabla.

## Cuentas

Todos empiezan como invitados, sin registrarse. En "Mi cuenta", el jugador puede guardar su cuenta con Google
para recuperarla en cualquier dispositivo. Conserva su apodo, sus puntajes, sus misiones y sus personajes.

- Google firma quién es el jugador y el servidor comprueba esa firma con `jose`
  (`apps/api/src/google.ts`). Solo se guarda el identificador de Google: ni correo, ni nombre, ni foto.
- Si esa cuenta de Google ya tiene un jugador, el juego pregunta antes de unirlos. Quedan el apodo de la cuenta
  guardada, el mejor puntaje de cada tabla y todos los personajes. No se puede deshacer.
- Cerrar sesión borra del dispositivo lo del jugador y deja los ajustes. Un invitado no puede cerrar sesión,
  porque perdería su cuenta.
- El ID de cliente es público (`GOOGLE_CLIENT_ID`, en `packages/contracts`). Google solo lo acepta desde los
  orígenes autorizados en su consola: `http://localhost:5173` y la web publicada. Por eso el botón no aparece
  al abrir el juego desde el celular con la dirección de la red local.

## Avión de récord

Cuando alguien adelanta a otro jugador y queda entre los 3 primeros de la tabla global, o el primero mejora
su marca, a los demás les pasa por detrás una avioneta con su apodo y sus puntos.

- El servidor lo decide al recibir la partida y lo guarda en `record_news`. `GET /news` da los del último
  minuto. La cantidad de puestos es `NEWS_RANKS`, en `packages/contracts`.
- El juego pregunta cada 15 segundos, solo mientras se juega (`apps/game/src/online/NewsFeed.ts`). Vercel
  repite la misma respuesta a todos durante 5 segundos, así que la base de datos recibe pocas consultas. Por
  eso la petición no lleva la sesión.
- A quien hizo el récord no le sale el suyo, y durante el tutorial no sale ninguno.
- En el panel de debug, "Avión de récord" muestra uno de ejemplo.

## Misiones

Tachu es gratis y cada uno de los demás personajes se gana con una misión. Las metas están en
`packages/contracts/src/missions.ts`. Al añadir un personaje, añade también su misión ahí y sus textos en
cada idioma.

- El juego avisa al terminar la partida, sin esperar al servidor, y guarda el progreso en el dispositivo.
- El servidor calcula el progreso con sus propias partidas (`runs`) y guarda en `player_skins` lo
  desbloqueado y lo elegido. No borres partidas terminadas: los rescates en total salen de ellas.
- Cuentan todos los modos. Una partida que empezó sin conexión se envía entera después, si ayudó a
  alguna misión. El servidor la repite antes de contarla y nunca entra en una tabla.

**Límite conocido:** en una partida sin conexión, la semilla la elige el juego y no se sabe cuánto duró.
Por eso solo sirve para los personajes, que no dan ventaja.

## Idiomas y accesibilidad

La primera vez, el juego usa el idioma del dispositivo y sus preferencias de menos movimiento y más
contraste. Después mandan los ajustes. Si el idioma no es español ni inglés, usa inglés.

- **Otro idioma:** crea su archivo en `src/config/texts` con los mismos textos que `es.ts` y añádelo en
  `src/config/texts.ts`. Los tipos avisan si falta alguno.
- **Reducir movimiento:** quita la cámara lenta, el zoom, la vibración de la cámara y el parallax, y
  también la lluvia, los rayos y las animaciones de los menús. Nada de la simulación cambia.
- **Alto contraste:** oscurece el paisaje y usa los mismos colores planos en todas las plataformas.

Los textos, `COLORS` y `ACCESSIBILITY` cambian mientras se juega: léelos al dibujar, no al cargar el
archivo.

## Iconos

Los iconos se dibujan desde los SVG de `design/icons/source`. Tras cambiar uno, ejecuta `pnpm icons`;
no edites a mano los archivos generados:

- `apps/game/public`: favicon de la versión de prueba en la web.
- `design/icons/mobile`: iOS (`icon-only`), capas de Android (`background`, `foreground` y
  `monochrome`) y Google Play. Usan los nombres que busca `@capacitor/assets`.
- `design/icons/steam`: icono de la app (184 × 184), acceso directo e `icon.ico` para el ejecutable.

De 32 px hacia abajo se usa `favicon.svg`, con menos detalles y más grandes.

## Base de datos

- `pnpm --filter @nailed/api db:generate`: crea la migración tras cambiar `src/db/schema.ts`.
- `pnpm --filter @nailed/api db:migrate`: la aplica a la base de datos de `.env.local`.

En Vercel, cada compilación de un preview aplica las migraciones. Producción nunca se migra sola: hay
que hacerlo a mano antes de publicar.

## Publicación

`vercel.json` define dos servicios en un solo proyecto: el juego en `/` y la API en `/api`, en Ohio
(`cle1`), junto a Neon. Variables necesarias en Vercel, con valores distintos en Preview y Production:
`DATABASE_URL`, `DATABASE_URL_UNPOOLED` y `API_SECRET`.
