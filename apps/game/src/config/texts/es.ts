import type { Board, ErrorCode, FREE_SKIN, MissionSkin, Platform } from '@nailed/contracts';
import type { EffectKind } from '@nailed/core';

const DATE = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function count(amount: number, name: string): string {
  return `${amount} ${name}${amount === 1 ? '' : 's'}`;
}

/** Every text of the game. The other languages must have the same ones. */
export const ES = {
  title: 'NAILED',
  play: 'Jugar',
  skins: 'Personajes',
  settings: 'Ajustes',
  record: (points: number) => `Récord: ${points}`,

  events: 'Eventos',
  shop: 'Tienda',
  soon: 'Pronto',
  comingSoon: '¡Próximamente!',
  eventsSoon: 'Retos especiales por tiempo limitado.\nYa estamos calentando.',
  shopSoon: 'Nuevos aspectos para tu personaje.\nSolo cambian cómo te ves, no cómo saltas.',
  understood: 'Entendido',

  skinDescriptions: {
    tachu: 'Una tachuela terca. Nació para quedar clavada y aun así le da pánico.',
    pico: 'Un tucán demasiado redondo para volar. Salta con mucho orgullo.',
    lento: 'Un perezoso con musgo en la cabeza. Colgarse es lo suyo.',
    copo: 'Una bola de pelo de la montaña. Nunca tiene frío.',
    volta: 'Un robot de reparto. Su cara es una pantalla que muestra lo que siente.',
    kira: 'Una atleta que entrena entre acantilados. Su trenza se mueve con el viento.',
  } satisfies Record<MissionSkin | typeof FREE_SKIN, string>,
  skinsNote: 'Todos saltan igual: solo cambia el aspecto.',
  mission: 'Misión',
  missions: {
    pico: (goal) => `Pasa ${goal} plataformas en una partida`,
    lento: (goal) => `Haz ${goal} rescates en total`,
    copo: (goal) => `Supera la Montaña nevada: llega a la plataforma ${goal}`,
    volta: (goal) => `Haz ${goal} perfectos seguidos`,
    kira: (goal) => `Llega a la Ciudad: plataforma ${goal}`,
  } satisfies Record<MissionSkin, (goal: number) => string>,
  missionProgress: (value: number, goal: number) => `${value}/${goal}`,
  newSkin: '¡Nuevo personaje!',
  useSkin: (name: string) => `Usar a ${name}`,
  later: 'Ahora no',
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
  showResult: 'Ver resultado',
  share: 'Compartir',
  shareText: (points: number, platforms: number) =>
    `Hice ${count(points, 'punto')} y pasé ${count(platforms, 'plataforma')} en Nailed. ¿Me superas?`,
  shareDailyText: (points: number) =>
    `Hice ${count(points, 'punto')} en el reto diario de Nailed. ¿Me superas?`,
  copied: 'Texto copiado',
  shareFailed: 'No se pudo compartir',

  daily: 'Reto diario',
  /** In UTC, like the challenge. */
  day: (time: number) => DATE.format(time),
  dailyRules: 'Las mismas plataformas para todos.\nInténtalo las veces que quieras.',
  dailyEnds: (hours: number, minutes: number) =>
    hours > 0 ? `Cambia en ${hours} h ${minutes} min` : `Cambia en ${minutes} min`,
  dailyBest: (points: number) => `Tu mejor de hoy: ${points}`,
  dailyFirst: 'Todavía no has jugado hoy',
  newDailyBest: '¡Tu mejor de hoy!',
  dailyRank: (rank: number) => `Puesto ${rank} de hoy`,
  dailyOffline: 'Sin conexión: el reto diario la necesita',
  tryAgain: 'Reintentar conexión',

  challenge: 'Retar a un amigo',
  challengeText: (points: number) =>
    `Te reto en Nailed: hice ${count(points, 'punto')}. Juega las mismas plataformas contra mi fantasma.`,
  challengeCopied: 'Enlace copiado',
  challengeReady: 'Enviar enlace',
  friendChallenge: 'Reto de un amigo',
  challenger: (nickname: string) => `${nickname} te reta`,
  challengeGoal: (points: number, platforms: number) =>
    `${count(points, 'punto')} · ${count(platforms, 'plataforma')}`,
  challengeRules: 'Juegas contra su fantasma, en las mismas\nplataformas. No cuenta para la tabla.',
  acceptChallenge: 'Aceptar reto',
  challengeErrors: {
    not_found: 'Este reto no existe o fue borrado',
    expired: 'Este reto ya venció',
    old: 'Este reto es de una versión anterior del juego',
  },
  beaten: (nickname: string) => `¡Superaste a ${nickname}!`,
  beatenBy: (points: number) => `Por ${count(points, 'punto')}`,
  tied: (nickname: string) => `¡Empataste con ${nickname}!`,
  rivalPoints: (nickname: string, points: number) => `${nickname}: ${count(points, 'punto')}`,
  notBeaten: (points: number) =>
    `Te ${points === 1 ? 'faltó' : 'faltaron'} ${count(points, 'punto')}`,

  leaderboard: 'Clasificación',
  boards: { global: 'Global', weekly: 'Semanal', daily: 'Diario' } satisfies Record<Board, string>,
  allPlatforms: 'Todas',
  platformNames: {
    web: 'Web',
    steam: 'Steam',
    android: 'Android',
    ios: 'iOS',
  } satisfies Record<Platform, string>,
  filter: (platform: string) => `Filtro: ${platform}`,
  page: (page: number, total: number) => `${page}/${total}`,
  loading: 'Cargando…',
  noScores: 'Todavía no hay puntajes.\n¡Haz el primero!',
  notRanked: 'Juega una partida para aparecer aquí',
  noConnection: 'Sin conexión',
  localOnly: 'Sin conexión: solo récord local',
  localRun: 'Partida sin conexión: solo récord local',
  outdated: 'Actualiza el juego para competir',
  sending: 'Enviando puntaje…',
  ranks: (global: number, weekly: number) => `Puesto ${global} global · ${weekly} semanal`,
  sent: 'Puntaje enviado',
  queued: 'Se enviará al volver la conexión',
  notCounted: 'Esta partida no contó para la tabla',

  /** In the banner of the plane, for everybody who is playing. */
  recordNews: (rank: number, points: number, nickname: string) =>
    `¡NUEVO RÉCORD!  ${nickname} · ${points} · n.º ${rank}`,

  account: 'Mi cuenta',
  guest: 'Invitado: solo en este dispositivo',
  saveWithGoogle: 'Guardar con Google',
  googleExplanation:
    'Recupera tu progreso en cualquier dispositivo. Conservas tu apodo, y no guardamos tu correo.',
  savedWithGoogle: 'Guardada con Google',
  accountTaken: 'Ya tienes una cuenta',
  accountTakenText: (record: number, nickname: string) =>
    `Tu cuenta de Google ya guarda a ${nickname} (récord: ${record}). Si las unes, queda ese apodo, el mejor puntaje de las dos y todos los personajes.`,
  joinAccounts: 'Unir y entrar',
  accountsJoined: 'Cuentas unidas',
  signOut: 'Cerrar sesión',
  signOutText:
    'Tu progreso queda guardado. Para recuperarlo, entra otra vez con Google en este u otro dispositivo.',
  yourNickname: 'Tu apodo',
  changeNickname: 'Cambiar apodo',
  nicknameRules: 'De 3 a 16 letras o números',
  save: 'Guardar',
  cancel: 'Cancelar',
  deleteAccount: 'Borrar cuenta',
  confirmDelete: 'Se borrarán tu apodo y tus puntajes en línea. No se puede deshacer.',
  confirmDeleteButton: 'Sí, borrar todo',
  accountDeleted: 'Cuenta borrada',
  errors: {
    invalid_nickname: 'Usa de 3 a 16 letras, números o espacios',
    offensive_nickname: 'Ese apodo no está permitido',
    rate_limited: 'Demasiados intentos. Espera un poco',
    invalid_credential: 'Google no confirmó tu cuenta. Inténtalo otra vez',
    already_linked: 'Tu cuenta ya está guardada con otra de Google',
  } satisfies Partial<Record<ErrorCode, string>>,
  unknownError: 'No se pudo. Inténtalo otra vez',

  music: 'Música',
  effectsVolume: 'Efectos',
  vibration: 'Vibración',
  fullscreen: 'Pantalla completa',
  reduceMotion: 'Reducir movimiento',
  highContrast: 'Alto contraste',
  language: 'Idioma',
  yes: 'Sí',
  no: 'No',
};

export type Texts = typeof ES;
