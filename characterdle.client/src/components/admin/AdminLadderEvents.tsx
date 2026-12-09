import { useEffect, useState, type FormEvent } from 'react';
import { useUpdatesResource } from '../../hooks/useUpdatesResource';
import { LADDER_DIFFICULTIES } from '../../lib/episodeLadder';
import { updateMutation } from '../../services/announcementsApi';
import type { AdminCatalogOptions } from '../../types/adminCatalog';
import { UpdatesError, UpdatesPagination } from '../updates/UpdatesCommon';

type CatalogEvent = { id: number; version: string; description: string; season: number; episode: number;
  characterId: number | null; character: string | null; enabled: boolean };
type PuzzleUse = { gameId: number; difficulty: number };
const path = '/api/admin/got/events';

function Correction({ token, row, close }: { token: string; row: CatalogEvent; close: (id?: number) => void }) {
  const options = useUpdatesResource<AdminCatalogOptions>(row.enabled ? '/api/admin/got/options' : null, token);
  const uses = useUpdatesResource<PuzzleUse[]>(`${path}/${row.id}/puzzles`, token);
  const [description, setDescription] = useState(row.description);
  const [episode, setEpisode] = useState(`${row.season}:${row.episode}`);
  const [characterId, setCharacter] = useState(row.characterId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changed = description.trim() !== row.description || episode !== `${row.season}:${row.episode}` || characterId !== row.characterId;
  useEffect(() => {
    if (!changed && !busy) return;
    const guard = (e: Event) => { if (busy || !window.confirm('Discard the unsaved event correction?')) e.preventDefault(); };
    const unload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('characterdle:before-navigate', guard);
    window.addEventListener('beforeunload', unload);
    return () => { window.removeEventListener('characterdle:before-navigate', guard); window.removeEventListener('beforeunload', unload); };
  }, [changed, busy]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!changed || !uses.data || !options.data || busy || !row.enabled) return;
    setBusy(true); setError('');
    const [season, number] = episode.split(':').map(Number);
    try {
      const replacement = await updateMutation<{ id: number }>(`${path}/${row.id}/corrections`, token, 'POST',
        { version: row.version, description: description.trim(), season, episode: number, characterId });
      close(replacement.id);
    } catch (err) { setError(err instanceof Error ? err.message : 'Correction could not be saved.'); setBusy(false); }
  }
  return <section className="glass-card admin-puzzle-tools">
    <h2>{row.enabled ? 'Correct' : 'Inspect retired'} event #{row.id}</h2><p>{row.description}</p>
    <h3>Existing puzzles</h3>
    <UpdatesError message={uses.error} retry={uses.reload} />
    {uses.loading && <p role="status">Checking puzzle history...</p>}
    {uses.data && <><p>{uses.data.length ? `${uses.data.length} generated puzzles keep the original event.` : 'No generated puzzles use this event.'}</p>
      {!!uses.data.length && <ul className="admin-puzzle-uses">{uses.data.map(p => <li key={`${p.gameId}-${p.difficulty}`}>#{p.gameId} / {LADDER_DIFFICULTIES[p.difficulty - 1]}</li>)}</ul>}</>}
    <UpdatesError message={options.error} retry={options.reload} />
    <form onSubmit={save}>
      {row.enabled && options.data && <fieldset disabled={busy}><legend>Replacement for newly generated puzzles</legend>
        <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={1000} required /></label>
        <label>Episode<select value={episode} onChange={e => setEpisode(e.target.value)}>
          {options.data.episodes.filter(ep => ep.show === 'got').map(ep => <option key={ep.id} value={`${ep.seasonNumber}:${ep.episodeNumber}`}>S{ep.seasonNumber} E{ep.episodeNumber}: {ep.title}</option>)}
        </select></label>
        <label>Portrait character<select value={characterId ?? ''} onChange={e => setCharacter(e.target.value ? Number(e.target.value) : null)}>
          <option value="">No portrait</option>{options.data.characters.map(c => <option key={c.id} value={c.id}>{c.displayName}</option>)}
        </select></label></fieldset>}
      <UpdatesError message={error} />
      <div className="admin-puzzle-actions">{row.enabled && <button className="primary-button" disabled={!description.trim() || !changed || busy || !uses.data || !options.data}>
        {busy ? 'Saving...' : 'Save for future puzzles'}</button>}
        <button type="button" className="secondary-button" disabled={busy} onClick={() => close()}>{changed ? 'Discard changes' : 'Back to events'}</button></div>
    </form></section>;
}

export function AdminLadderEvents({ token }: { token: string }) {
  const events = useUpdatesResource<CatalogEvent[]>(path, token);
  const [selected, setSelected] = useState<CatalogEvent | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [season, setSeason] = useState('');
  const [episode, setEpisode] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('');
  const matched = (events.data ?? []).filter(row => (status === 'all' || row.enabled === (status === 'active'))
    && (!season || row.season === Number(season)) && (!episode || row.episode === Number(episode))
    && `${row.id} ${row.description} ${row.character ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const current = Math.min(page, Math.max(1, Math.ceil(matched.length / 20)));
  if (selected) return <Correction key={selected.id} row={selected} token={token} close={id => {
    if (id) setNotice(`Event #${id} is active. Original #${selected.id} is preserved for existing puzzles.`);
    events.reload(); setSelected(null);
  }} />;
  return <section className="glass-card admin-puzzle-tools"><h2>Episode Ladder events</h2>
    <p>Find an event to review its puzzle history or correct it for future games.</p>
    {notice && <p role="status">{notice}</p>}
    <div className="admin-puzzle-filters">
      <label>Search<input type="search" value={query} placeholder="Description, character or ID" onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
      <label>Season<select value={season} onChange={e => { setSeason(e.target.value); setPage(1); }}><option value="">All</option>
        {Array.from({ length: 8 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
      <label>Episode<select value={episode} onChange={e => { setEpisode(e.target.value); setPage(1); }}><option value="">All</option>
        {Array.from({ length: 10 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
      <label>Status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="active">Active</option><option value="retired">Retired</option><option value="all">All</option></select></label>
    </div>
    <UpdatesError message={events.error} retry={events.reload} />
    {events.loading && <p role="status">Loading events...</p>}
    {events.data && <><p>{matched.length} matching events</p>
      <div className="admin-puzzle-scroll"><table><thead><tr><th>Episode</th><th>Event</th><th>Portrait</th><th>Action</th></tr></thead>
      <tbody>{matched.slice((current - 1) * 20, current * 20).map(row => <tr key={row.id}><td>S{row.season} E{row.episode}</td>
        <td>{row.description}<small>#{row.id}{!row.enabled && ' / Retired'}</small></td><td>{row.character ?? 'None'}</td>
        <td><button className="updates-text-button" onClick={() => { setNotice(''); setSelected(row); }}>{row.enabled ? 'Review & edit' : 'View history'}</button></td></tr>)}</tbody></table></div>
      <UpdatesPagination page={current} hasNextPage={matched.length > current * 20} onChange={setPage} /></>}
  </section>;
}
