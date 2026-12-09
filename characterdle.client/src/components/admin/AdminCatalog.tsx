import { useUpdatesResource } from '../../hooks/useUpdatesResource';
import type { CatalogColumn } from '../../lib/adminCatalogTable';
import type { AdminCatalogOptions, AdminCharacter, AdminQuote } from '../../types/adminCatalog';
import { UpdatesError } from '../updates/UpdatesCommon';
import { EditableCatalogTable } from './EditableCatalogTable';
import { quoteColumns } from '../../lib/adminQuoteColumns';

const characters: CatalogColumn<AdminCharacter>[] = [
  { key: 'id', label: 'ID', kind: 'readonly', value: r => r.id },
  { key: 'displayName', label: 'Name', kind: 'text', maxLength: 200, value: r => r.displayName, wide: true },
  { key: 'isActive', label: 'Active', kind: 'boolean', value: r => r.isActive ? 'Yes' : 'No' },
  { key: 'aliases', label: 'Aliases', kind: 'list', value: r => r.aliases.join('\n') || null, wide: true },
  { key: 'gender', label: 'Gender', kind: 'text', maxLength: 100, value: r => r.gender },
  { key: 'species', label: 'Species', kind: 'text', maxLength: 100, value: r => r.species },
  { key: 'house', label: 'Houses', kind: 'list', value: r => r.house.join('\n') || null, wide: true },
  { key: 'occupation', label: 'Roles', kind: 'list', value: r => r.occupation.join('\n') || null, wide: true },
  { key: 'debutSeason', label: 'Debut season', kind: 'number', min: 0, max: 8, value: r => r.debutSeason },
  { key: 'lastSeason', label: 'Last season', kind: 'number', min: 0, max: 8, value: r => r.lastSeason },
  { key: 'alive', label: 'Status', kind: 'boolean', value: r => r.alive ? 'Alive' : 'Dead' },
  { key: 'portraitUrl', label: 'Portrait URL', kind: 'url', optional: true, maxLength: 2048, value: r => r.portraitUrl, wide: true },
];

export function AdminCharacters({ token, target }: { token: string; target?: { id: number; finish: (saved: boolean, row?: AdminCharacter) => void } }) {
  const result = useUpdatesResource<AdminCharacter[]>('/api/admin/got/characters', token);
  const rows = target ? result.data?.filter(row => row.id === target.id) : result.data;
  return <><UpdatesError message={result.error} retry={result.reload} />
    {result.loading && <p role="status">Loading characters...</p>}
    {target && (result.error || rows?.length === 0) && <><p>Could not open this character for editing.</p><button className="secondary-button" onClick={() => target.finish(false)}>Back to report</button></>}
    {rows && (!target || rows.length > 0) && <EditableCatalogTable title="GOT Characters" token={token} path="/api/admin/got/characters"
      initialRows={rows} columns={characters} finishTarget={target?.finish} refresh={result.reload} />}</>;
}

export function AdminQuotes({ token }: { token: string }) {
  const result = useUpdatesResource<AdminQuote[]>('/api/admin/got/quotes', token);
  const options = useUpdatesResource<AdminCatalogOptions>('/api/admin/got/options', token);
  function refresh() { result.reload(); options.reload(); }
  return <><UpdatesError message={result.error || options.error} retry={refresh} />
    {(result.loading || options.loading) && <p role="status">Loading quotes...</p>}
    {result.data && options.data && <EditableCatalogTable title="Quotes" token={token} path="/api/admin/got/quotes"
      initialRows={result.data} columns={quoteColumns(options.data)} refresh={refresh} />}</>;
}
