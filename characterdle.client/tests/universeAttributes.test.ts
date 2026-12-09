import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareAttributeValue, formatAttributeValue, withShowAttribute } from '../src/lib/universeAttributes.ts';
import { getCharacterBoardAttributeGroups } from '../src/lib/characterBoardLayout.ts';
import type { UniverseAttributeDefinition } from '../src/types/universeGame.ts';

const roles: UniverseAttributeDefinition = { key: 'occupation', label: 'Roles', kind: 'list', emptyLabel: 'ERROR' };

for (const key of ['debutSeason', 'lastSeason']) {
  test(`${key} compares only the season number, even across different shows`, () => {
    const def = { key, label: key, kind: 'number' } as const;
    for (const i of [1, 3, 8]) {
      const guess = withShowAttribute({ [key]: i }, 'got')[key];
      for (const j of [1, 3, 8]) {
        const answer = withShowAttribute({ [key]: j }, 'hotd')[key];
        const result = compareAttributeValue(def, guess, answer);
        assert.equal(result.tone, i === j ? 'correct' : 'neutral');
        assert.equal(result.indicator?.direction, i < j ? 'up' : i > j ? 'down' : undefined);
        assert.equal(result.indicator?.value ?? result.label, formatAttributeValue(def, guess));
      }
    }
  });
}

test('status and show are independently graded and stacked even without an identity column', () => {
  const status = { key: 'alive', kind: 'boolean', label: 'Status' } as const;
  const show = { key: 'show', kind: 'string', label: 'Show' } as const;
  assert.equal(compareAttributeValue(status, true, true).tone, 'correct');
  assert.equal(compareAttributeValue(show, 'HOTD', 'GOT').tone, 'neutral');
  assert.equal(compareAttributeValue(status, true, false).tone, 'neutral');
  assert.equal(compareAttributeValue(show, 'HOTD', 'HOTD').tone, 'correct');
  assert.equal(withShowAttribute({}, 'akotsk').show, 'KOTSK');
  assert.deepEqual(withShowAttribute({}, null), {});
  assert.deepEqual(getCharacterBoardAttributeGroups([show, status])[0].entries.map(e => e.definition.key), ['alive','show']);
  assert.equal(getCharacterBoardAttributeGroups([status])[0].kind, 'attribute');
});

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
