import type { ReactNode } from 'react';
import { getUniverseGamePath } from '../../lib/siteRouting';
import type { Announcement } from '../../types/announcements';
import type { GameMode } from '../../types/game';
import { RouteLink } from '../ui/RouteLink';
import { GameExample } from './GameExample';

const games = [
  { mode: 'character', name: 'Characterdle', description: 'Guess the hidden character using house, role and season clues.' },
  { mode: 'quote', name: 'Quote', description: 'Name the character who said the line.' },
  { mode: 'episode_ladder', name: 'Episode Ladder', description: 'Put five events in order, from earliest to latest.' },
] as const;

interface DailyGamesProps {
  children?: ReactNode;
  onPlay?: (mode: GameMode) => void;
  post?: Pick<Announcement, 'title' | 'slug'> | null;
}

function Arrow() {
  return (
    <svg aria-hidden="true" className="home-arrow" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h18m-7-7 7 7-7 7" />
    </svg>
  );
}

export function DailyGames({ children, onPlay, post }: DailyGamesProps) {
  return (
    <main className="page page-launcher">
      <header className="home-intro">
        <p className="home-kicker">Game of Thrones</p>
        <h1>Today&rsquo;s Games</h1>
      </header>
      <div className="home-layout">
        <nav className="home-games" aria-label="Daily games">
          {games.map(({ mode, name, description }) => (
            <RouteLink
              key={mode}
              href={getUniverseGamePath('got', mode, null)}
              className="home-game glass-card"
              onNavigate={onPlay ? () => onPlay(mode) : undefined}
              aria-label={`Play ${name}: ${description}`}
            >
              <GameExample mode={mode} />
              <strong className="home-label">{name}</strong>
              <span className="home-play primary-button">Play <Arrow /></span>
            </RouteLink>
          ))}
        </nav>
        {post && (
          <a className="home-announcement" href={`/updates/${encodeURIComponent(post.slug)}`}>
            <span className="home-kicker">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 8H5a3.5 3.5 0 0 0 0 7h3l10 4V4L8 8Zm0 0v7m-4 0 1.5 6H9l-1.5-6M21 11.5h1M21 7l1-1m-1 10 1 1" />
              </svg>
              Latest announcement
            </span>
            <strong>{post.title}</strong>
            <span className="home-read"><span>Read update</span><Arrow /></span>
          </a>
        )}
        {children}
      </div>
    </main>
  );
}
