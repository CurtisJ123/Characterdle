import type { AdminCatalogOptions, AdminQuote, CatalogShow } from '../types/adminCatalog';
import type { CatalogColumn, CatalogDraft } from './adminCatalogTable';

const names: Record<CatalogShow, string> = {
  got: 'Game of Thrones', hotd: 'House of the Dragon', akotsk: 'A Knight of the Seven Kingdoms',
};

export function quoteColumns({ characters, episodes }: AdminCatalogOptions): CatalogColumn<AdminQuote>[] {
  const seasons = (show: string) => [...new Set(episodes.filter(e => e.show === show).map(e => e.seasonNumber))].sort((a, b) => a - b);
  const eligibleEpisodes = (draft: CatalogDraft) => episodes.filter(e => e.show === draft.show && e.seasonNumber === Number(draft.seasonNumber));
  const name = (id: number) => characters.find(c => c.id === id)?.displayName ?? `Unknown #${id}`;
  return [
    { key: 'id', label: 'ID', kind: 'readonly', value: r => r.id },
    { key: 'show', label: 'Show', kind: 'select', textSelect: true, value: r => names[r.show],
      options: () => Object.entries(names).filter(([show]) => episodes.some(e => e.show === show)).map(([value, label]) => ({ value, label })),
      change: (draft, show) => ({ ...draft, show, seasonNumber: String(seasons(show)[0] ?? ''), episodeNumber: '', episodeTitleId: '', characterId: '' }) },
    { key: 'seasonNumber', label: 'Season', kind: 'select', value: r => r.seasonNumber,
      options: draft => seasons(draft.show).map(n => ({ value: String(n), label: String(n) })),
      change: (draft, seasonNumber) => ({ ...draft, seasonNumber, episodeNumber: '', episodeTitleId: '' }) },
    { key: 'episodeTitleId', label: 'Episode title', kind: 'select', wide: true,
      value: r => episodes.find(e => e.id === r.episodeTitleId)?.title ?? null,
      options: draft => eligibleEpisodes(draft).map(e => ({ value: String(e.id), label: `E${e.episodeNumber}: ${e.title}` })),
      change: (draft, id) => {
        const ep = eligibleEpisodes(draft).find(e => String(e.id) === id);
        return { ...draft, episodeNumber: String(ep?.episodeNumber ?? ''), episodeTitleId: String(ep?.id ?? '') };
      } },
    { key: 'episodeNumber', label: 'Episode', kind: 'number', derived: true, value: r => r.episodeNumber },
    { key: 'characterId', label: 'Character', kind: 'select', wide: true, value: r => name(r.characterId),
      search: r => `${name(r.characterId)} ${r.characterId}`,
      options: draft => characters.filter(c => c.show === draft.show).map(c => ({ value: String(c.id), label: `${c.displayName} (#${c.id})` })) },
    { key: 'quoteText', label: 'Quote', kind: 'multiline', maxLength: 10000, wide: true, value: r => r.quoteText },
  ];
}
