import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { gameExamples } from '../src/components/launcher/gameExamples.ts';
import { compareAttributeValue } from '../src/lib/universeAttributes.ts';

test('home cards have ten distinct examples each and quotes use at most two short lines', () => {
  for (const examples of Object.values(gameExamples)) {
    assert.equal(examples.length, 10);
    assert.equal(new Set(examples.map(example => JSON.stringify(example))).size, 10);
  }
  for (const lines of gameExamples.quote) {
    assert.ok(lines.length <= 2);
    assert.ok(lines.every(line => line.length <= 17));
  }
});

test('the second guess fits the first row of clues and all three shows are represented', () => {
  for (const [answer, second, first] of gameExamples.character) {
    assert.equal(new Set([answer.show, second.show, first.show]).size, 3);
    for (const [key, kind] of [['house', 'list'], ['show', 'string'], ['lastSeason', 'number']] as const) {
      const definition = { key, kind, label: key };
      assert.deepEqual(
        compareAttributeValue(definition, first[key], second[key]),
        compareAttributeValue(definition, first[key], answer[key]),
        `${second.name} contradicts ${first.name}'s ${key} clue`,
      );
    }
  }
});

test('all home preview portraits exist locally', () => {
  const portraits = [
    ...gameExamples.character.flat().map(guess => guess.image),
    ...gameExamples.episode_ladder.flat().map(([slug]) => `/images/GOTCharacterImages/${slug}.webp`),
  ];
  for (const path of new Set(portraits)) {
    assert.ok(existsSync(new URL(`../public${path}`, import.meta.url)), path);
  }
});
