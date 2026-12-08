import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareAttributeValue, formatAttributeValue, qualifySeasonAttributes } from '../src/lib/universeAttributes.ts';
import type { UniverseAttributeDefinition } from '../src/types/universeGame.ts';

const roles: UniverseAttributeDefinition = { key: 'occupation', label: 'Roles', kind: 'list', emptyLabel: 'ERROR' };

for (const key of ['debutSeason', 'lastSeason']) {
  test(`${key} follows story order, then season within each show`, () => {
    const def = { key, label: key, kind: 'number' } as const;
    const clue = (show: string, n: number) => qualifySeasonAttributes({ [key]: n }, show)[key];
    const ordered = [clue('hotd', 1), clue('hotd', 3), clue('akotsk', 1), clue('got', 1), clue('got', 8)];
    for (const [i, guess] of ordered.entries()) {
      for (const [j, answer] of ordered.entries()) {
        const result = compareAttributeValue(def, guess, answer);
        assert.equal(result.tone, i === j ? 'correct' : 'neutral');
        assert.equal(result.indicator?.direction, i < j ? 'up' : i > j ? 'down' : undefined);
        assert.equal(result.indicator?.value ?? result.label, formatAttributeValue(def, guess));
      }
    }
    assert.deepEqual(ordered.map(v => formatAttributeValue(def, v)), ['HOTD S1','HOTD S3','KOTSK S1','GOT S1','GOT S8']);
    assert.equal(compareAttributeValue(def, clue('got', 1), clue('hotd', 3)).label, 'GOT S1. Answer is earlier.');
    assert.equal(compareAttributeValue(def, clue('unknown', 1), clue('got', 1)).indicator, undefined);
    assert.equal(compareAttributeValue(def, 1, clue('got', 1)).tone, 'neutral');
    assert.equal(compareAttributeValue(def, 1, 2).indicator?.value, '1');
  });
}

test('role hints and guess cells preserve the database order, including later admin changes', () => {
  const original = ['King', 'Lord Commander', "Night's Watch"];
  const reordered = ["Night's Watch", 'King', 'Lord Commander'];
  for (const values of [original, reordered]) {
    const expected = values.join(', ');
    assert.equal(formatAttributeValue(roles, values), expected);
    assert.deepEqual(compareAttributeValue(roles, values, original), { label: expected, tone: 'correct' });
  }
});

test('role comparisons ignore order without mutating either input array', () => {
  const current = ['Knight', 'Lord'];
  const answer = ['Lord', 'Knight'];
  assert.deepEqual(compareAttributeValue(roles, current, answer), { label: 'Knight, Lord', tone: 'correct' });
  assert.deepEqual(compareAttributeValue(roles, current, ['Knight']), { label: 'Knight, Lord', tone: 'partial' });
  assert.deepEqual(compareAttributeValue(roles, current, ['Queen']), { label: 'Knight, Lord', tone: 'neutral' });
  assert.deepEqual(current, ['Knight', 'Lord']);
  assert.deepEqual(answer, ['Lord', 'Knight']);
});
