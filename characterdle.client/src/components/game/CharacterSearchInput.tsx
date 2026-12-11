import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { getOrderedCharacterPrefixMatches } from '../../lib/characterSearch';
import { showCodes } from '../../lib/universeAttributes';
import type { UniverseCharacter } from '../../types/universeGame';
import { CharacterPortrait } from './CharacterPortrait';
import './CharacterSearchInput.css';

export type CharacterChoice = Pick<UniverseCharacter, 'id' | 'displayName' | 'aliases' | 'canGuess' | 'portraitUrl'>
  & Partial<Pick<UniverseCharacter, 'attributes'>>;

interface Props<T extends CharacterChoice> {
  characters: T[];
  query: string;
  onQueryChange: (value: string) => void;
  onPick: (character: T) => void;
  inputProps: Pick<InputHTMLAttributes<HTMLInputElement>, 'id' | 'placeholder' | 'disabled' | 'autoFocus' | 'aria-label'>;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
  selectionOnly?: boolean;
  selected?: T | null;
  confirmedShow?: string;
}

export function CharacterSearchInput<T extends CharacterChoice>({
  characters, query, onQueryChange, onPick, inputProps, inputRef, children, selectionOnly, selected, confirmedShow,
}: Props<T>) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [dismissed, setDismissed] = useState(false);
  const [highlight, setHighlight] = useState<number | null>(null);
  const showResults = !!query.trim() && !inputProps.disabled && !selected && !dismissed;
  const matches = showResults
    ? getOrderedCharacterPrefixMatches(characters, query).slice(0, 8) : [];
  const activeIndex = Math.max(0, matches.findIndex(c => c.id === highlight));
  const active = matches[activeIndex];
  function dismiss() { setDismissed(true); setHighlight(null); }
  function pick(character: T) { dismiss(); onPick(character); }
  useEffect(() => {
    const box = list.current;
    const row = box?.children[activeIndex];
    if (!box || !row) return;
    const item = row.getBoundingClientRect(), bounds = box.getBoundingClientRect();
    if (item.bottom > bounds.bottom) box.scrollTop += item.bottom - bounds.bottom;
    else if (item.top < bounds.top) box.scrollTop -= bounds.top - item.top;
  }, [activeIndex, active?.id]);
  useEffect(() => {
    if (!showResults) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [showResults]);
  const field = <div ref={root} className="search-input-stack" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget) || e.relatedTarget?.closest('.hint-trigger-wrap')) dismiss();
  }} onKeyDown={e => {
    if (showResults && e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      e.currentTarget.querySelector('input')?.focus({ preventScroll: true });
      dismiss();
    }
  }}>
    <div className={children ? 'search-input-row' : undefined}>
      <input {...inputProps} ref={inputRef} className="character-search-input" type="text" value={query}
        role="combobox" aria-autocomplete="list" aria-expanded={!!active} aria-controls={active ? listId : undefined}
        aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
        autoComplete="off" onFocus={() => setDismissed(false)} onClick={() => setDismissed(false)}
        onChange={e => { setDismissed(false); setHighlight(null); onQueryChange(e.target.value); }} onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            if (active && !e.repeat) pick(active);
          } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && query.trim()) {
            e.preventDefault();
            if (dismissed) { setDismissed(false); return; }
            const next = Math.max(0, Math.min(matches.length - 1, activeIndex + (e.key === 'ArrowDown' ? 1 : -1)));
            setHighlight(matches[next]?.id ?? null);
          }
        }} />
      {children}
    </div>
    {active && <div ref={list} id={listId} className="search-suggestions" role="listbox" aria-label="Matching characters">
      {matches.map(c => <button key={c.id} id={`${listId}-${c.id}`} className="suggestion-row" type="button"
        role="option" aria-selected={c.id === active.id} tabIndex={-1}
        onPointerMove={e => { if (e.pointerType === 'mouse') setHighlight(c.id); }}
        onMouseDown={e => e.preventDefault()} onClick={() => pick(c)}>
        <CharacterPortrait character={c} variant="suggestion" />
        <span className="suggestion-copy"><strong>{c.displayName}</strong>
          {c.attributes?.show && characters.some(other => other.id !== c.id && other.displayName === c.displayName) &&
            <small>{showCodes(c.attributes.show).join(', ')}</small>}
          {c.aliases[0] && <small>{c.aliases[0]}</small>}</span>
        {active.id === c.id && <kbd className="suggestion-enter" aria-hidden="true">Enter</kbd>}
      </button>)}
    </div>}
    {showResults && !active && <div className="search-suggestions search-empty" role="status">
      {confirmedShow ? `No remaining ${confirmedShow} characters match` : 'No characters match'} &ldquo;{query.trim()}&rdquo;.
    </div>}
  </div>;
  if (selectionOnly) return field;
  return <form className="search-box" aria-label="Submit a guess" onSubmit={e => {
    e.preventDefault();
    if (active) pick(active);
  }}>{field}</form>;
}
