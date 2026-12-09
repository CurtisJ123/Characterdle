import { useEffect, useEffectEvent, useState } from 'react';
import { bugReportTypes, type BugReportKind } from '../../lib/bugReportTypes';
import { updateMutation, updatesRequest } from '../../services/announcementsApi';
import { UpdatesError, UpdatesPagination } from '../updates/UpdatesCommon';
import { AdminCharacters } from './AdminCatalog';
import type { AdminCharacter } from '../../types/adminCatalog';

type Report = { id: string; kind: BugReportKind; reporter: string; character: string | null; characterId: number | null; details: string; createdAt: string; solved: boolean };
type ReportPage = { items: Report[]; page: number; hasNextPage: boolean };

function SolvedControl({ report, token, onSaved }: { report: Report; token: string; onSaved: (value: boolean) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save(solved: boolean) {
    setSaving(true); setError('');
    try {
      await updateMutation(`/api/admin/bug-reports/${report.id}/solved`, token, 'PUT', { solved });
      onSaved(solved);
    } catch { setError('Could not save the status. Try again.'); }
    finally { setSaving(false); }
  }
  return <><label className="admin-report-solved"><input type="checkbox" checked={report.solved} disabled={saving}
    onChange={e => void save(e.target.checked)} />Solved</label>
    {error && <span role="alert">{error}</span>}</>;
}

export function AdminBugReports({ token, onOpened }: { token: string; onOpened: (id: string) => void }) {
  const [editing, setEditing] = useState<Report | null>(null);
  const [notice, setNotice] = useState('');
  const [request, setRequest] = useState({ page: 1 });
  const [data, setData] = useState<ReportPage>();
  const [error, setError] = useState('');
  const opened = useEffectEvent(onOpened);
  useEffect(() => {
    const controller = new AbortController();
    const { page } = request;
    void updatesRequest<ReportPage>(`/api/admin/bug-reports?page=${page}`, token,
      { signal: controller.signal }).then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        if (page === 1 && result.items.length) opened(result.items[0].id);
      }, e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load reports.'); });
    return () => controller.abort();
  }, [token, request]);
  function load(page: number) {
    setError(''); setData(undefined); setRequest({ page });
  }
  if (editing?.characterId) {
    const finish = (saved: boolean, row?: AdminCharacter) => {
      if (row) setData(current => current && ({ ...current, items: current.items.map(r =>
        r.characterId === row.id ? { ...r, character: row.displayName } : r) }));
      setEditing(null);
      setNotice(saved ? 'Character saved. You can now mark the report solved.' : '');
      requestAnimationFrame(() => document.getElementById(`report-edit-${editing.id}`)?.focus());
    };
    return <><aside className="glass-card admin-posts"><b>Editing {editing.character} for this report</b><p>{editing.details}</p></aside>
      <AdminCharacters token={token} target={{ id: editing.characterId, finish }} /></>;
  }
  return <section className="glass-card admin-posts">
    <div className="updates-editor-heading"><h2>Bug reports</h2>
      <button className="secondary-button" onClick={() => load(1)}>Refresh inbox</button></div>
    <UpdatesError message={error} retry={() => load(request.page)} />
    {notice && <p role="status">{notice}</p>}
    {!data && !error && <p role="status">Loading reports...</p>}
    {data && <>{!data.items.length && <p>No bug reports yet.</p>}
      <ol className="admin-report-list">{data.items.map(r => <li key={r.id}>
        <div className="admin-comment-context"><span className="admin-source-badge">{bugReportTypes[r.kind]}</span>
          {r.character && <b>{r.character}</b>}
          {r.characterId && <button className="secondary-button" id={`report-edit-${r.id}`} onClick={() => { setNotice(''); setEditing(r); }}>Edit character</button>}
          <SolvedControl report={r} token={token} onSaved={solved => setData(current => current && ({
            ...current, items: current.items.map(item => item.id === r.id ? { ...item, solved } : item),
          }))} /></div>
        <p>{r.details}</p><small>{r.reporter} &middot; <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString()}</time></small>
      </li>)}</ol>
      <UpdatesPagination page={data.page} hasNextPage={data.hasNextPage} onChange={p => load(p)} />
    </>}
  </section>;
}
