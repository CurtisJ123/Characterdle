import { useDeferredValue, useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { getOrderedCharacterPrefixMatches } from '../../lib/characterSearch';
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
}

export function CharacterSearchInput<T extends CharacterChoice>({
  characters, query, onQueryChange, onPick, inputProps, inputRef, children, selectionOnly, selected,
}: Props<T>) {
  const deferredQuery = useDeferredValue(query);
  const root = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const showResults = !!query.trim() && !selected && !dismissed;
  const matches = showResults
    ? getOrderedCharacterPrefixMatches(characters, deferredQuery).slice(0, 8) : [];
  useEffect(() => {
    if (!showResults) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setDismissed(true);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [showResults]);
  return <div ref={root} className="search-input-stack" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setDismissed(true);
  }} onKeyDown={e => {
    if (showResults && e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      e.currentTarget.querySelector('input')?.focus({ preventScroll: true });
      setDismissed(true);
    }
  }}>
    <div className={children ? 'search-input-row' : undefined}>
      <input {...inputProps} ref={inputRef} className="character-search-input" type="text" value={query}
        autoComplete="off" onFocus={() => setDismissed(false)} onClick={() => setDismissed(false)}
        onChange={e => { setDismissed(false); onQueryChange(e.target.value); }} onKeyDown={e => {
          if (!selectionOnly || e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          // Enter picks the current top match without submitting the surrounding report form.
          e.preventDefault();
          const first = showResults && getOrderedCharacterPrefixMatches(characters, e.currentTarget.value)[0];
          if (first) onPick(first);
        }} />
      {children}
    </div>
    {matches.length > 0 && <div className="search-suggestions" role="group" aria-label="Matching characters">
      {matches.map(c => <button key={c.id} className="suggestion-row" type="button"
        onMouseDown={e => e.preventDefault()} onClick={() => onPick(c)}>
        <CharacterPortrait character={c} variant="suggestion" />
        <span className="suggestion-copy"><strong>{c.displayName}</strong>
          {typeof c.attributes?.show === 'string' && characters.some(other => other.id !== c.id && other.displayName === c.displayName) &&
            <small>{c.attributes.show}</small>}
          {c.aliases[0] && <small>{c.aliases[0]}</small>}</span>
      </button>)}
    </div>}
    {selectionOnly && showResults && query === deferredQuery && !matches.length &&
      <div className="search-suggestions" role="status"><small>No matching characters.</small></div>}
  </div>;
}
