import { DEFAULT_SKIN, SKINS } from '../config/skins/index.ts';

export const MAX_VOLUME = 5;

export interface Settings {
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
  tutorialDone: boolean;
  settings: Settings;
}

export function defaultSave(): SaveData {
  return {
    record: 0,
    daily: { day: '', points: 0 },
    skin: DEFAULT_SKIN.id,
    tutorialDone: false,
    settings: { music: 3, effects: 4, vibration: true },
  };
}

/** Reads a save field by field, so a damaged or old one only loses what cannot be read. */
export function parseSave(text: string | undefined): SaveData {
  const save = defaultSave();
  const data = readObject(text);
  const settings = asObject(data['settings']);
  const { record, skin, tutorialDone } = data;
  const { day, points } = asObject(data['daily']);
  if (isPoints(record)) save.record = record;
  if (typeof day === 'string' && isPoints(points)) save.daily = { day, points };
  if (SKINS.some(({ id }) => id === skin)) save.skin = String(skin);
  if (typeof tutorialDone === 'boolean') save.tutorialDone = tutorialDone;
  for (const key of ['music', 'effects'] as const) {
    const volume = settings[key];
    if (Number.isInteger(volume) && Number(volume) >= 0 && Number(volume) <= MAX_VOLUME) {
      save.settings[key] = Number(volume);
    }
  }
  if (typeof settings['vibration'] === 'boolean') save.settings.vibration = settings['vibration'];
  return save;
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
