import { useUpdatesResource } from '../../hooks/useUpdatesResource';
import { LADDER_DIFFICULTIES } from '../../lib/episodeLadder';
import { UpdatesError } from '../updates/UpdatesCommon';

type Day = { date: string; gameId: number | null; characterId: number | null; character: string | null; quoteId: number | null; ladder: number[] };

export function AdminPuzzleHealth({ token }: { token: string }) {
  const health = useUpdatesResource<Day[]>('/api/admin/got/puzzle-health', token);
  const days = health.data ?? [];
  function repeat(field: 'characterId' | 'quoteId', day: Day) {
    const others = days.filter(d => day[field] != null && d[field] === day[field] && d.gameId !== day.gameId);
    return others.length > 0 && <small className="admin-puzzle-warning">Also used in {others.map(d => `#${d.gameId}`).join(', ')}</small>;
  }
  return <section className="glass-card admin-puzzle-tools"><div className="updates-editor-heading"><h2>Daily puzzle health</h2>
    <button className="secondary-button" disabled={health.loading} onClick={health.reload}>Refresh</button></div>
    <p>Today and the last six days, Eastern time. Repeats are flagged within this window. Ladder puzzles can be generated on first play; this check never generates or changes a game.</p>
    <UpdatesError message={health.error} retry={health.reload} />{health.loading && <p role="status">Checking puzzles...</p>}
    {health.data && <div className="admin-puzzle-scroll"><table><thead><tr><th>Game day</th><th>Character</th><th>Quote</th><th>Episode Ladder</th></tr></thead>
      <tbody>{days.map(d => <tr key={`${d.date}:${d.gameId}`}><td>{d.date}<small>{d.gameId == null ? 'No daily game' : `Game #${d.gameId}`}</small></td>
        <td>{d.character ?? 'Missing'}{repeat('characterId', d)}</td><td>{d.quoteId == null ? 'Missing' : `Quote #${d.quoteId}`}{repeat('quoteId', d)}</td>
        <td>{d.ladder.length}/5 generated{d.ladder.length !== 5 && <small className="admin-puzzle-warning">Missing: {LADDER_DIFFICULTIES.filter((_, i) => !d.ladder.includes(i + 1)).join(', ')}</small>}</td>
      </tr>)}</tbody></table></div>}
  </section>;
}
