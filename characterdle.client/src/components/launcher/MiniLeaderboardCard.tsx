import { useState } from 'react';
import type { UniverseLeaderboardState } from '../../types/leaderboard';
import { RouteLink } from '../ui/RouteLink';
import { StreakEmblem } from '../ui/StreakEmblem';
import { UserAvatar } from '../ui/UserAvatar';

interface MiniLeaderboardCardProps {
  leaderboard: UniverseLeaderboardState;
  onViewAll: () => void;
}

export function MiniLeaderboardCard({ leaderboard, onViewAll }: MiniLeaderboardCardProps) {
  const [wins, setWins] = useState(false);
  const { data, isLoading, error } = leaderboard;
  const leaders = wins
    ? data?.rows.slice(0, 3).map(row => ({ ...row, score: row.totalWins }))
    : data?.streakRows.slice(0, 3).map(row => ({ ...row, score: row.currentStreak }));

  return (
    <section className="home-leaders" aria-labelledby="home-leaders-title">
      <header className="home-section-title">
        <h2 id="home-leaders-title">Leaderboard</h2>
        <div className="home-switch" role="group" aria-label="Rank by">
          <button type="button" aria-pressed={!wins} onClick={() => setWins(false)}>Streaks</button>
          <button type="button" aria-pressed={wins} onClick={() => setWins(true)}>Wins</button>
        </div>
        <RouteLink href="/got/leaderboard" onNavigate={onViewAll}>Full leaderboard</RouteLink>
      </header>
      {leaders?.length ? (
        <ol>
          {leaders.map(player => (
            <li key={player.userId}>
              <span className="home-rank">#{player.rank}</span>
              <UserAvatar avatarUrl={player.avatarUrl} displayName={player.displayName} isPremium={player.showSupporterBadge} />
              <strong>{player.displayName}</strong>
              <span className="home-score">
                {!wins && <StreakEmblem showCount={false} streak={player.currentStreak} />}
                {player.score} {wins ? 'win' : 'day'}{player.score === 1 ? '' : 's'}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted-copy" role="status">
          {error ? 'Leaderboard unavailable' : isLoading ? 'Loading scores...' : 'No scores yet.'}
        </p>
      )}
    </section>
  );
}
