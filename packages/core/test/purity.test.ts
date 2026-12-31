import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = new URL('../src/', import.meta.url);
const files = readdirSync(source).filter((name) => name.endsWith('.ts'));

describe('core', () => {
  it.each(files)('%s only imports other files of core', (name) => {
    const text = readFileSync(new URL(name, source), 'utf8');
    for (const [, path] of text.matchAll(/from '([^']+)'/g)) expect(path).toMatch(/^\.\/\w+\.ts$/);
    expect(text).not.toMatch(/import\(/);
  });

  it.each(files)('%s does not know about skins or landscapes', (name) => {
    const text = readFileSync(new URL(name, source), 'utf8');
    expect(text).not.toMatch(/skin|landscape|biome|character(?:id|name)/i);
  });
});
