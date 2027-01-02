import type { Texts } from './es.ts';

const DATE = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function count(amount: number, name: string): string {
  return `${amount} ${name}${amount === 1 ? '' : 's'}`;
}

export const EN: Texts = {
  title: 'NAILED',
  play: 'Play',
  skins: 'Characters',
  settings: 'Settings',
  record: (points) => `Best: ${points}`,

  events: 'Events',
  shop: 'Shop',
  soon: 'Soon',
  comingSoon: 'Coming soon!',
  eventsSoon: 'Special challenges for a limited time.\nWe are already warming up.',
  shopSoon: 'New looks for your character.\nThey change your look, not your jump.',
  understood: 'Got it',

  skinDescriptions: {
    tachu: 'A stubborn thumbtack. Born to get nailed, and still terrified of it.',
    pico: 'A toucan too round to fly. Jumps with great pride.',
    lento: 'A sloth with moss on its head. Hanging around comes naturally.',
    copo: 'A ball of fur from the mountain. Never feels the cold.',
    volta: 'A delivery robot. Its face is a screen that shows what it feels.',
    kira: 'An athlete who trains among cliffs. Her braid moves with the wind.',
  },
  skinsNote: 'They all jump the same: only the looks change.',
  mission: 'Mission',
  missions: {
    pico: (goal) => `Pass ${goal} platforms in one run`,
    lento: (goal) => `Make ${goal} rescues in total`,
    copo: (goal) => `Get past the Snowy Mountain: reach platform ${goal}`,
    volta: (goal) => `Land ${goal} perfects in a row`,
    kira: (goal) => `Get to the City: platform ${goal}`,
  },
  missionProgress: (value, goal) => `${value}/${goal}`,
  newSkin: 'New character!',
  useSkin: (name) => `Use ${name}`,
  later: 'Not now',
  done: 'Done',

  hold: 'Press and hold',
  release: 'Release!',
  pressOnGreen: 'Press on green!',
  nailed: 'THUNK!',
  perfect: (points) => `Perfect! +${points}`,
  rescued: (points) => `Rescue! +${points}`,
  landed: (points) => `+${points}`,

  wind: (level, total) => `Wind ${level}/${total}`,
  effects: { ice: 'Ice', rain: 'Rain', moving: 'Moving' },
  newEffects: {
    wind: 'Wind! It pushes you in the air',
    ice: 'Ice! You slide when you land',
    rain: 'Rain! Less time to rescue yourself',
    moving: 'Moving platforms!',
  },

  pause: 'Paused',
  resume: 'Resume',
  restart: 'Restart',
  home: 'Home',

  gameOver: 'You fell!',
  newRecord: 'New record!',
  platforms: 'Platforms',
  rescues: 'Rescues',
  bestStreak: 'Best streak',
  retry: 'Try again',
  showResult: 'Show result',
  share: 'Share',
  shareText: (points, platforms) =>
    `I scored ${count(points, 'point')} and passed ${count(platforms, 'platform')} in Nailed. Can you beat me?`,
  shareDailyText: (points) =>
    `I scored ${count(points, 'point')} in today's Nailed challenge. Can you beat me?`,
  copied: 'Text copied',
  shareFailed: 'Could not share',

  daily: 'Daily challenge',
  day: (time) => DATE.format(time),
  dailyRules: 'The same platforms for everyone.\nTry as many times as you like.',
  dailyEnds: (hours, minutes) =>
    hours > 0 ? `Changes in ${hours} h ${minutes} min` : `Changes in ${minutes} min`,
  dailyBest: (points) => `Your best today: ${points}`,
  dailyFirst: 'You have not played today yet',
  newDailyBest: 'Your best today!',
  dailyRank: (rank) => `Rank ${rank} today`,
  dailyOffline: 'Offline: the daily challenge needs a connection',
  tryAgain: 'Try to connect again',

  challenge: 'Challenge a friend',
  challengeText: (points) =>
    `I challenge you in Nailed: I scored ${count(points, 'point')}. Play the same platforms against my ghost.`,
  challengeCopied: 'Link copied',
  challengeReady: 'Send link',
  friendChallenge: "A friend's challenge",
  challenger: (nickname) => `${nickname} challenges you`,
  challengeGoal: (points, platforms) =>
    `${count(points, 'point')} · ${count(platforms, 'platform')}`,
  challengeRules:
    'You play against their ghost, on the same\nplatforms. It does not count for the ranking.',
  acceptChallenge: 'Accept',
  challengeErrors: {
    not_found: 'This challenge does not exist or was deleted',
    expired: 'This challenge has expired',
    old: 'This challenge is from an older version of the game',
  },
  beaten: (nickname) => `You beat ${nickname}!`,
  beatenBy: (points) => `By ${count(points, 'point')}`,
  tied: (nickname) => `You tied with ${nickname}!`,
  rivalPoints: (nickname, points) => `${nickname}: ${count(points, 'point')}`,
  notBeaten: (points) => `You were ${count(points, 'point')} short`,

  leaderboard: 'Ranking',
  boards: { global: 'Global', weekly: 'Weekly', daily: 'Daily' },
  allPlatforms: 'All',
  platformNames: { web: 'Web', steam: 'Steam', android: 'Android', ios: 'iOS' },
  filter: (platform) => `Filter: ${platform}`,
  page: (page, total) => `${page}/${total}`,
  loading: 'Loading…',
  noScores: 'No scores yet.\nBe the first!',
  notRanked: 'Play a run to appear here',
  noConnection: 'Offline',
  localOnly: 'Offline: local record only',
  localRun: 'Offline run: local record only',
  outdated: 'Update the game to compete',
  sending: 'Sending score…',
  ranks: (global, weekly) => `Rank ${global} global · ${weekly} weekly`,
  sent: 'Score sent',
  queued: 'It will be sent when you are back online',
  notCounted: 'This run did not count for the ranking',

  recordNews: (rank, points, nickname) => `NEW RECORD!  ${nickname} · ${points} · #${rank}`,

  account: 'My account',
  guest: 'Guest: only on this device',
  saveWithGoogle: 'Save with Google',
  googleExplanation:
    'Get your progress back on any device. You keep your nickname, and we do not store your email.',
  savedWithGoogle: 'Saved with Google',
  accountTaken: 'You already have an account',
  accountTakenText: (record, nickname) =>
    `Your Google account already has ${nickname} (record: ${record}). If you join them, you keep that nickname, the best score of both and every character.`,
  joinAccounts: 'Join and sign in',
  accountsJoined: 'Accounts joined',
  signOut: 'Sign out',
  signOutText:
    'Your progress is saved. To get it back, sign in again with Google on this or another device.',
  yourNickname: 'Your nickname',
  changeNickname: 'Change nickname',
  nicknameRules: '3 to 16 letters or numbers',
  save: 'Save',
  cancel: 'Cancel',
  deleteAccount: 'Delete account',
  confirmDelete: 'Your nickname and your online scores will be deleted. This cannot be undone.',
  confirmDeleteButton: 'Yes, delete everything',
  accountDeleted: 'Account deleted',
  errors: {
    invalid_nickname: 'Use 3 to 16 letters, numbers or spaces',
    offensive_nickname: 'That nickname is not allowed',
    rate_limited: 'Too many tries. Wait a little',
    invalid_credential: 'Google did not confirm your account. Try again',
    already_linked: 'Your account is already saved with another one of Google',
  },
  unknownError: 'It did not work. Try again',

  music: 'Music',
  effectsVolume: 'Effects',
  vibration: 'Vibration',
  fullscreen: 'Full screen',
  reduceMotion: 'Reduce motion',
  highContrast: 'High contrast',
  language: 'Language',
  yes: 'On',
  no: 'Off',
};
