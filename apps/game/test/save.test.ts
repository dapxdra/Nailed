import { describe, expect, it } from 'vitest';
import { FREE_SKIN, MISSION_SKINS } from '@nailed/contracts';
import { SKINS } from '../src/config/skins/index.ts';
import {
  defaultSave,
  forgetPlayer,
  helpsMissions,
  isNewPlayer,
  isUnlocked,
  parseSave,
  serializeSave,
  updateProgress,
  type SaveData,
} from '../src/save/SaveData.ts';

describe('save', () => {
  it('reads what it wrote', () => {
    const save: SaveData = {
      record: 87,
      daily: { day: '2027-01-01', points: 21 },
      skin: 'pico',
      unlocked: ['pico'],
      progress: { platforms: 24, rescues: 6, streak: 3 },
      tutorialDone: true,
      settings: {
        music: 0,
        effects: 5,
        vibration: false,
        reduceMotion: true,
        highContrast: true,
        language: 'en',
      },
    };
    expect(parseSave(serializeSave(save))).toEqual(save);
  });

  it.each([undefined, '', 'not json', 'null', '[]', '7'])('starts again with %j', (text) => {
    expect(parseSave(text)).toEqual(defaultSave());
  });

  it('only loses the damaged fields', () => {
    const text = JSON.stringify({
      record: 12,
      daily: { day: 20270101, points: 4 },
      skin: 'nobody',
      unlocked: ['nobody', 7],
      progress: { platforms: -4, rescues: 'many', streak: 2.5 },
      tutorialDone: 'yes',
      settings: { music: 99, effects: 2.5, vibration: false, reduceMotion: 1, language: 'fr' },
    });
    const { settings, ...rest } = defaultSave();
    expect(parseSave(text)).toEqual({
      ...rest,
      record: 12,
      settings: { ...settings, vibration: false },
    });
    expect(parseSave('{"record":-1}').record).toBe(0);
  });
});

describe('preferences of the device', () => {
  const device = { language: 'en', reduceMotion: true, highContrast: false } as const;

  it('are used until the player chooses', () => {
    expect(parseSave(undefined, device).settings).toMatchObject(device);
    // From before these settings existed.
    const old = parseSave('{"record":9,"settings":{"music":1}}', device);
    expect(old).toMatchObject({ record: 9, settings: { ...device, music: 1 } });
  });

  it('never win over the settings', () => {
    const chosen = { language: 'es', reduceMotion: false, highContrast: true };
    const text = JSON.stringify({ settings: chosen });
    expect(parseSave(text, device).settings).toMatchObject(chosen);
  });
});

describe('missions', () => {
  const at = (platforms: number, rescues = 0, streak = 0) => ({ platforms, rescues, streak });

  it('has one for every skin but the first', () => {
    expect(SKINS.map(({ id }) => id).sort()).toEqual([FREE_SKIN, ...MISSION_SKINS].sort());
    expect(SKINS[0].id).toBe(FREE_SKIN);
  });

  it('unlocks each skin once, exactly at its goal', () => {
    const save = defaultSave();
    expect(updateProgress(save, at(19, 14, 9))).toEqual([]);
    expect(updateProgress(save, at(20))).toEqual(['pico']);
    expect(updateProgress(save, at(20))).toEqual([]);
    expect(updateProgress(save, at(0, 15))).toEqual(['lento']);
    expect(updateProgress(save, at(40, 0, 10))).toEqual(['volta']);
    expect(updateProgress(save, at(61))).toEqual(['copo', 'kira']);
    expect(save.progress).toEqual(at(61, 15, 10));
  });

  it('believes the server when the device has forgotten', () => {
    const save = defaultSave();
    expect(updateProgress(save, at(3), ['kira', 'nobody'])).toEqual(['kira']);
    expect(isUnlocked(save, 'kira')).toBe(true);
    expect(isUnlocked(save, 'nobody')).toBe(false);
    // Behind the device, it takes nothing away.
    updateProgress(save, at(0));
    expect(save).toMatchObject({ unlocked: ['kira'], progress: at(3) });
  });

  it('goes back to the first skin when the chosen one is locked', () => {
    // From before the missions.
    expect(parseSave('{"record":90,"skin":"kira"}')).toMatchObject({ record: 90, skin: FREE_SKIN });
    const earned = parseSave('{"skin":"copo","progress":{"platforms":41}}');
    expect(earned).toMatchObject({ skin: 'copo', unlocked: ['pico', 'copo'] });
  });

  it('forgets the player but not the settings of the device', () => {
    const save = defaultSave();
    expect(isNewPlayer(save)).toBe(true);
    updateProgress(save, at(61, 20, 12));
    Object.assign(save, { record: 90, skin: 'kira', tutorialDone: true });
    save.settings.music = 1;
    expect(isNewPlayer(save)).toBe(false);
    forgetPlayer(save);
    const { settings } = defaultSave();
    expect(save).toEqual({
      ...defaultSave(),
      tutorialDone: true,
      settings: { ...settings, music: 1 },
    });
  });

  it('knows which runs are worth sending later', () => {
    const save = defaultSave();
    updateProgress(save, at(30, 2, 4));
    expect(helpsMissions(save, at(30, 2, 4))).toBe(false);
    expect(helpsMissions(save, at(31, 2, 4))).toBe(true);
    expect(helpsMissions(save, at(30, 3, 4))).toBe(true);
    updateProgress(save, at(61));
    expect(helpsMissions(save, at(70, 2, 4))).toBe(false);
  });
});
