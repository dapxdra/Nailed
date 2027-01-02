import {
  isComplete,
  MISSION_SKINS,
  MISSIONS,
  NO_PROGRESS,
  type MissionSkin,
  type Progress,
} from '@nailed/contracts';
import type { Accessibility } from '../config/accessibility.ts';
import { DEFAULT_SKIN } from '../config/skins/index.ts';
import { isLanguage, type Language } from '../config/texts.ts';

export const MAX_VOLUME = 5;

/** What a device already knows about its player. */
export interface Preferences extends Accessibility {
  language: Language;
}

export interface Settings extends Preferences {
  /** Whole numbers from 0 to `MAX_VOLUME`. */
  music: number;
  effects: number;
  vibration: boolean;
}

export interface SaveData {
  /** Most points in a run. */
  record: number;
  /** Most points in the last daily challenge that was played. */
  daily: { day: string; points: number };
  /** `id` of the chosen skin. */
  skin: string;
  /** The skins that the player has earned. */
  unlocked: MissionSkin[];
  /** For the missions of the others. */
  progress: Progress;
  tutorialDone: boolean;
  settings: Settings;
}

const NO_PREFERENCES: Preferences = { language: 'es', reduceMotion: false, highContrast: false };

export function defaultSave(preferences = NO_PREFERENCES): SaveData {
  return {
    record: 0,
    daily: { day: '', points: 0 },
    skin: DEFAULT_SKIN.id,
    unlocked: [],
    progress: NO_PROGRESS,
    tutorialDone: false,
    settings: { music: 3, effects: 4, vibration: true, ...preferences },
  };
}

/**
 * Reads a save field by field, so a damaged or old one only loses what cannot be read. The
 * preferences of the device are for what the player has not chosen yet.
 */
export function parseSave(text: string | undefined, preferences?: Preferences): SaveData {
  const save = defaultSave(preferences);
  const data = readObject(text);
  const settings = asObject(data['settings']);
  const { record, skin, unlocked, tutorialDone } = data;
  const { day, points } = asObject(data['daily']);
  if (isPoints(record)) save.record = record;
  if (typeof day === 'string' && isPoints(points)) save.daily = { day, points };
  const { platforms, rescues, streak } = asObject(data['progress']);
  const read = (value: unknown) => (isPoints(value) ? value : 0);
  updateProgress(
    save,
    { platforms: read(platforms), rescues: read(rescues), streak: read(streak) },
    Array.isArray(unlocked) ? unlocked : [],
  );
  if (typeof skin === 'string' && isUnlocked(save, skin)) save.skin = skin;
  if (typeof tutorialDone === 'boolean') save.tutorialDone = tutorialDone;
  for (const key of ['music', 'effects'] as const) {
    const volume = settings[key];
    if (Number.isInteger(volume) && Number(volume) >= 0 && Number(volume) <= MAX_VOLUME) {
      save.settings[key] = Number(volume);
    }
  }
  for (const key of ['vibration', 'reduceMotion', 'highContrast'] as const) {
    const value = settings[key];
    if (typeof value === 'boolean') save.settings[key] = value;
  }
  if (isLanguage(settings['language'])) save.settings.language = settings['language'];
  return save;
}

/** Forgets everything of the player, whose account is in the server. The device keeps its settings. */
export function forgetPlayer(save: SaveData): void {
  const { settings, tutorialDone } = save;
  Object.assign(save, { ...defaultSave(), settings, tutorialDone });
}

/** Whether there is nothing to lose. */
export function isNewPlayer({ record, progress }: SaveData): boolean {
  return record === 0 && progress.platforms === 0;
}

export function isUnlocked({ unlocked }: SaveData, skin: string): boolean {
  return skin === DEFAULT_SKIN.id || unlocked.some((id) => id === skin);
}

/**
 * Takes the best of what the device and the server know, because either may be behind the other.
 * Returns the skins that were locked until now.
 */
export function updateProgress(
  save: SaveData,
  { platforms, rescues, streak }: Progress,
  unlocked: readonly unknown[] = [],
): MissionSkin[] {
  const progress = {
    platforms: Math.max(save.progress.platforms, platforms),
    rescues: Math.max(save.progress.rescues, rescues),
    streak: Math.max(save.progress.streak, streak),
  };
  const added = MISSION_SKINS.filter(
    (id) => !isUnlocked(save, id) && (unlocked.includes(id) || isComplete(MISSIONS[id], progress)),
  );
  save.progress = progress;
  save.unlocked = [...save.unlocked, ...added];
  return added;
}

/** Whether that progress is nearer to any skin that is still locked. */
export function helpsMissions(save: SaveData, progress: Progress): boolean {
  return MISSION_SKINS.some((id) => {
    const { kind } = MISSIONS[id];
    return !isUnlocked(save, id) && progress[kind] > save.progress[kind];
  });
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save);
}

function isPoints(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function readObject(text: string | undefined): Record<string, unknown> {
  try {
    return asObject(JSON.parse(text ?? '{}'));
  } catch {
    return {};
  }
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? { ...value } : {};
}
