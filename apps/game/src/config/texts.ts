import type { EffectKind } from '@nailed/core';

/** Every text of the game, in one place to translate it later. */
export const TEXTS = {
  title: 'NAILED',
  play: 'Jugar',
  skins: 'Personajes',
  settings: 'Ajustes',
  record: (points: number) => `Récord: ${points}`,

  skinsNote: 'Todos saltan igual: solo cambia el aspecto.',
  done: 'Listo',

  hold: 'Mantén presionado',
  release: '¡Suelta!',
  pressOnGreen: '¡Pulsa en verde!',
  nailed: '¡TOC!',
  perfect: (points: number) => `¡Perfecto! +${points}`,
  rescued: (points: number) => `¡Rescate! +${points}`,
  landed: (points: number) => `+${points}`,

  wind: (level: number, total: number) => `Viento ${level}/${total}`,
  effects: { ice: 'Hielo', rain: 'Lluvia', moving: 'En movimiento' } satisfies Record<
    Exclude<EffectKind, 'wind'>,
    string
  >,
  newEffects: {
    wind: '¡Viento! Te empuja en el aire',
    ice: '¡Hielo! Resbalas al aterrizar',
    rain: '¡Lluvia! Menos tiempo de rescate',
    moving: '¡Plataformas en movimiento!',
  } satisfies Record<EffectKind, string>,

  pause: 'Pausa',
  resume: 'Continuar',
  restart: 'Reiniciar',
  home: 'Inicio',

  gameOver: '¡Caíste!',
  newRecord: '¡Nuevo récord!',
  platforms: 'Plataformas',
  rescues: 'Rescates',
  bestStreak: 'Mejor racha',
  retry: 'Reintentar',
  share: 'Compartir',
  shareText: (points: number, platforms: number) =>
    `Hice ${points} puntos y pasé ${platforms} plataformas en Nailed. ¿Me superas?`,
  copied: 'Texto copiado',
  shareFailed: 'No se pudo compartir',

  music: 'Música',
  effectsVolume: 'Efectos',
  vibration: 'Vibración',
  fullscreen: 'Pantalla completa',
  yes: 'Sí',
  no: 'No',
} as const;
