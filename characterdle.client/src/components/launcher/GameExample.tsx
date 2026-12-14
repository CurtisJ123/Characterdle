import { useState } from 'react';
import { getMobileAttributeLabel } from '../../lib/characterBoardLayout';
import { compareAttributeValue } from '../../lib/universeAttributes';
import type { GameMode } from '../../types/game';
import { AttributeChip } from '../game/AttributeChip';
import { gameExamples } from './gameExamples';
import '../game/AttributeChip.css';
import './GameExample.css';

const attributes = [
  { key: 'house', label: 'House', kind: 'list' },
  { key: 'show', label: 'Show', kind: 'string' },
  { key: 'lastSeason', label: 'Last season', kind: 'number' },
] as const;

function Clues({ index }: { index: number }) {
  const guesses = gameExamples.character[index];
  const exampleAnswer = guesses[0];
  return (
    <span className="example-chart">
      <span><b>Guess</b>{attributes.map(({ key, label }) => <b key={key}>{label}</b>)}</span>
      {guesses.map(guess => (
        <span key={guess.image}>
          <span><img src={guess.image} alt="" />{guess.name}</span>
          {attributes.map(attribute => {
            const cell = compareAttributeValue(attribute, guess[attribute.key], exampleAnswer[attribute.key]);
            return <AttributeChip key={attribute.key} {...cell} label={getMobileAttributeLabel(attribute, cell.label) ?? cell.label} />;
          })}
        </span>
      ))}
    </span>
  );
}

function Quotation({ index }: { index: number }) {
  const [first, second] = gameExamples.quote[index];
  return (
    <span className="example-quote">
      <span>&ldquo;</span>
      <span>{first}{second && <><br />{second}</>}</span>
      <span className="example-speaker">?</span>
    </span>
  );
}

function Order({ index }: { index: number }) {
  const events = gameExamples.episode_ladder[index];
  return (
    <span className="example-order">
      {events.map(([slug, description], i) => (
        <span key={slug}>
          <b>{i + 1}</b>
          <img src={`/images/GOTCharacterImages/${slug}.webp`} alt="" />
          <span>{description}</span>
          {i === 0 ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v3" />
            </svg>
          ) : <i />}
        </span>
      ))}
    </span>
  );
}

export function GameExample({ mode }: { mode: GameMode }) {
  const [index] = useState(() =>
    typeof window === 'undefined' ? 0 : Math.floor(Math.random() * gameExamples[mode].length),
  );
  const Example = mode === 'character' ? Clues : mode === 'quote' ? Quotation : Order;
  const preview = <Example index={index} />;

  return (
    <span className="home-example" aria-hidden="true">
      {/* Avoid flashing and downloading the default portraits before the client picks its own. */}
      {typeof window === 'undefined' ? <noscript>{preview}</noscript> : preview}
    </span>
  );
}
