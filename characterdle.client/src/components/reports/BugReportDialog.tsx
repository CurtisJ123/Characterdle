import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useUpdatesResource } from '../../hooks/useUpdatesResource';
import { CharacterSearchInput, type CharacterChoice } from '../game/CharacterSearchInput';
import { bugReportTypes, type BugReportKind } from '../../lib/bugReportTypes';
import { updateMutation } from '../../services/announcementsApi';
import './BugReportDialog.css';

export default function BugReportDialog({ token, onClose }: { token: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [kind, setKind] = useState<BugReportKind | ''>('');
  const [query, setQuery] = useState('');
  const [character, setCharacter] = useState<CharacterChoice | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const choices = useUpdatesResource<CharacterChoice[]>(kind === 'character' ? '/api/bug-reports/characters' : null, token);

  useEffect(() => {
    const el = dialog.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => { el.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || !kind || !details.trim() || (kind === 'character' && !character)) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      await updateMutation('/api/bug-reports', token, 'POST',
        { kind, details: details.trim(), characterId: kind === 'character' ? character?.id : null });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send your report. Please try again.');
    } finally { submitting.current = false; setBusy(false); }
  }

  return createPortal(<dialog ref={dialog} className="bug-report-dialog" aria-labelledby="bug-report-heading"
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="bug-report-heading">{sent ? 'Report sent' : 'Report a bug'}</h2>
    {sent ? <><p role="status">Thanks for letting us know. Your report is in the admin inbox.</p>
      <button className="primary-button" onClick={onClose}>Done</button></> :
      <form onSubmit={submit}><fieldset disabled={busy}>
        <label>Report type<select required value={kind} onChange={e => {
          setKind(e.target.value as BugReportKind); setCharacter(null); setQuery(''); setError('');
        }}><option value="" disabled>Choose a type</option>
          {Object.entries(bugReportTypes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
        {kind === 'character' && <>
          <div className="bug-report-character"><label htmlFor="report-character">Character
            {character && <small className="selected-note" aria-hidden="true">Selected</small>}</label>
            <CharacterSearchInput selectionOnly characters={choices.data ?? []} query={query} selected={character}
              inputProps={{ id: 'report-character', placeholder: choices.loading ? 'Loading characters...' : 'Type a name', disabled: !choices.data }}
              onQueryChange={text => { setQuery(text); setCharacter(null); }}
              onPick={choice => { setCharacter(choice); setQuery(choice.displayName); }} />
          </div>
          {choices.error && <p role="alert">{choices.error} <button type="button" onClick={choices.reload}>Retry</button></p>}
        </>}
        <label>What happened?<textarea required rows={5} maxLength={2000} value={details}
          placeholder="Tell us what you saw and what you expected. Include the game number if you know it."
          onChange={e => setDetails(e.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="bug-report-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button className="primary-button" disabled={!details.trim() || !kind || (kind === 'character' && !character)}>
            {busy ? 'Sending...' : 'Send report'}</button></div>
      </fieldset></form>}
  </dialog>, document.body);
}
