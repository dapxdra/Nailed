import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, serializeSave } from '../src/save/SaveData.ts';

describe('save', () => {
  it('reads what it wrote', () => {
    const save = {
      record: 87,
      daily: { day: '2027-01-01', points: 21 },
      skin: 'kira',
      tutorialDone: true,
      settings: { music: 0, effects: 5, vibration: false },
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
      tutorialDone: 'yes',
      settings: { music: 99, effects: 2.5, vibration: false },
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
