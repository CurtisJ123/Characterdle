import assert from 'node:assert/strict';
import test from 'node:test';
import { quoteColumns } from '../src/lib/adminQuoteColumns.ts';
import { catalogDraft, catalogPayload, type CatalogDraft } from '../src/lib/adminCatalogTable.ts';

test('switching series or season clears stale IDs and only offers matching speakers and episodes', () => {
  const cols = quoteColumns({
    characters: [{ id: 20, displayName: 'Daeron', show: 'hotd' }, { id: 30, displayName: 'Daeron', show: 'akotsk' }],
    episodes: [{ id: 10, show: 'got', seasonNumber: 1, episodeNumber: 1, title: 'Winter Is Coming' },
      { id: 11, show: 'hotd', seasonNumber: 1, episodeNumber: 1, title: 'The Heirs of the Dragon' },
      { id: 12, show: 'akotsk', seasonNumber: 1, episodeNumber: 1, title: 'The Hedge Knight' },
      { id: 13, show: 'hotd', seasonNumber: 2, episodeNumber: 1, title: 'A Son for a Son' }],
  });
  const col = (key: string) => cols.find(c => c.key === key)!;
  let draft: CatalogDraft = catalogDraft({ id: 1, version: '1', show: 'hotd', characterId: 20, quoteText: 'Keep my text',
    seasonNumber: 1, episodeNumber: 1, episodeTitleId: 11 }, cols);
  draft = col('seasonNumber').change!(draft, '2');
  assert.equal(draft.episodeTitleId, '');
  assert.equal(draft.characterId, '20');
  assert.deepEqual(col('episodeTitleId').options!(draft).map(o => o.value), ['13']);
  draft = col('show').change!(draft, 'akotsk');
  assert.equal(draft.characterId, '');
  assert.equal(draft.seasonNumber, '1');
  assert.equal(draft.episodeNumber, '');
  assert.deepEqual(col('episodeTitleId').options!(draft).map(o => o.value), ['12']);
  assert.deepEqual(col('characterId').options!(draft).map(o => o.value), ['30']);
  draft = col('episodeTitleId').change!(draft, '12');
  assert.deepEqual(catalogPayload({ ...draft, characterId: '30' }, cols), { show: 'akotsk', seasonNumber: 1,
    episodeTitleId: 12, episodeNumber: 1, characterId: 30, quoteText: 'Keep my text' });
});
