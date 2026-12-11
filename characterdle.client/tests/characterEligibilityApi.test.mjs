import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'vite';
import { buildQuoteGameData } from '../src/lib/quoteGameData.ts';
import { formatQuoteEpisodeLabel } from '../src/lib/quotePrompt.ts';

let api;
before(async () => {
  const bundle = await build({ configFile: false, envFile: false, publicDir: false, logLevel: 'error',
    plugins: [{ name: 'offline-game-api', enforce: 'pre',
      resolveId(source) { if (source.endsWith('/lib/runtimeConfig')) return '\0test-config'; },
      load(id) { if (id === '\0test-config') return 'export const buildApiUrl = path => `http://game.test${path}`;'; },
    }], build: { ssr: 'src/services/universeGameApi.ts', write: false },
  });
  const entry = bundle.output.find(item => item.type === 'chunk' && item.isEntry);
  api = await import(`data:text/javascript;base64,${Buffer.from(entry.code).toString('base64')}`);
});

const character = { id: 345, displayName: 'Little Sam', aliases: [], attributes: {}, portraitUrl: '/images/sam.webp' };
const game = {
  id: 105, dateTime: '2026-10-06', universeId: 'got', universeName: 'Game of Thrones',
  characterStats: { averageGuessSampleSize: 0, averageGuesses: null, playCount: 0 },
  quoteStats: null, quotePrompt: null, attributeDefinitions: [],
};

test('temporary failures can retry the same board without caching a failed request', async t => {
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => ++requests === 1
    ? Response.json({}, { status: 503 })
    : Response.json({ ...game, answerCharacter: character, characters: [character] }));
  await assert.rejects(api.getUniverseGame('got', 111), api.canRetryGameLoad);
  assert.equal((await api.getUniverseGame('got', 111)).id, game.id);
  assert.equal(requests, 2);
  for (const status of [403, 404]) assert.equal(api.canRetryGameLoad(new api.UniverseGameApiError('', status)), false);
  for (const status of [408, 429, 500]) assert.equal(api.canRetryGameLoad(new api.UniverseGameApiError('', status)), true);
  assert.equal(api.canRetryGameLoad(new TypeError('Failed to fetch')), true);
});

test('daily and random API mapping preserves eligibility without dropping historical rendering data', async t => {
  const inactive = { ...character, canGuess: false };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, answerCharacter: inactive, characters: [inactive] }));
  for (const result of [await api.getUniverseGame('got', 105), await api.getRandomUniverseGame('got', 'quote')]) {
    assert.equal(result.characters.length, 1);
    assert.equal(result.characters[0].canGuess, false);
    assert.equal(result.answerCharacter.canGuess, false);
  }
});

test('historical eligibility and older server payloads remain playable', async t => {
  for (const canGuess of [true, undefined]) {
    const entry = { ...character, canGuess };
    t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, answerCharacter: entry, characters: [entry] }));
    const result = await api.getRandomUniverseGame('got', 'character');
    assert.equal(result.characters[0].canGuess, true);
  }
});

test('profile portrait options remain independent of guess eligibility', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([{ ...character, canGuess: false }]));
  assert.deepEqual(await api.getUniverseCharacterAvatarOptions('got'), [
    { id: 345, displayName: 'Little Sam', portraitUrl: '/images/sam.webp' },
  ]);
});

test('quote hints use the linked episode show in scheduled and random games, even with identical episode numbers', async t => {
  const speaker = { ...character, show: 'got' };
  for (const [index, [show, title, label]] of [
    ['got', 'Winter Is Coming', 'GOT'],
    ['hotd', 'The Heirs of the Dragon', 'HOTD'],
    ['akotsk', 'The Hedge Knight', 'KOTSK'],
  ].entries()) {
    const quotePrompt = { id: 73 + index, text: 'Test quote', characterId: speaker.id, show,
      seasonNumber: 1, episodeNumber: 1, episodeTitle: title };
    t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, quotePrompt, answerCharacter: character, characters: [speaker] }));
    for (const result of [await api.getUniverseGame('got', 201 + index), await api.getRandomUniverseGame('got', 'quote')]) {
      assert.equal(formatQuoteEpisodeLabel(buildQuoteGameData(result).prompt), `${label} \u00b7 S1 E1 - ${title}`);
    }
  }
});

test('quotes without episode metadata use the speaker series or the legacy GOT catalog, not the daily character', async t => {
  const answer = { ...character, id: 640, show: 'hotd' };
  for (const [show, label] of [['akotsk', 'KOTSK'], [undefined, 'GOT']]) {
    const quotePrompt = { id: 80, text: 'Test quote', characterId: character.id, seasonNumber: 2, episodeNumber: 4 };
    t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, quotePrompt, answerCharacter: answer,
      characters: [answer, { ...character, show }] }));
    const result = await api.getRandomUniverseGame('got', 'quote');
    assert.equal(formatQuoteEpisodeLabel(buildQuoteGameData(result).prompt), `${label} \u00b7 S2 E4`);
  }
});

test('archive and random games keep numeric seasons and add one independent show clue', async t => {
  const attributes = { debutSeason: 1, lastSeason: 3, occupation: ['King'] };
  const guess = { ...character, attributes, show: 'got' };
  const answer = { ...character, attributes, show: 'hotd', id: 640 };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, answerCharacter: answer, characters: [guess,answer] }));
  for (const result of [await api.getUniverseGame('got', 106), await api.getRandomUniverseGame('got', 'character')]) {
    assert.equal(result.attributeDefinitions.filter(d => d.key === 'show').length, 1);
    for (const [c,show] of [[result.answerCharacter,'HOTD'],[result.characters[0],'GOT'],[result.characters[1],'HOTD']]) {
      assert.deepEqual(c.attributes, { ...attributes, show });
    }
  }
});

test('daily, archive and random payloads keep crossover appearances on a single selectable character', async t => {
  const crossover = { ...character, show: 'got', additionalShows: ['akotsk'] };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...game, answerCharacter: crossover, characters: [crossover] }));
  for (const result of [await api.getUniverseGame('got', null), await api.getUniverseGame('got', 311), await api.getRandomUniverseGame('got', 'character')]) {
    assert.equal(result.characters.length, 1);
    assert.deepEqual(result.characters[0].attributes.show, ['GOT','KOTSK']);
    assert.deepEqual(result.answerCharacter.attributes.show, result.characters[0].attributes.show);
  }
});
