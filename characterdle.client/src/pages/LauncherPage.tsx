import { DailyGames } from '../components/launcher/DailyGames';
import { MiniLeaderboardCard } from '../components/launcher/MiniLeaderboardCard';
import { useEpisodeLadderPreload } from '../hooks/useEpisodeLadderPreload';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { useUpdatesResource } from '../hooks/useUpdatesResource';
import type { Announcement } from '../types/announcements';
import type { GameMode } from '../types/game';
import type { NavigateToPage } from '../types/routes';
import type { UserProfile } from '../types/user';
import '../styles/launcher.css';

interface LauncherPageProps {
  accessToken: string | null;
  authError: Error | null;
  isPremiumLoading?: boolean;
  fullArchiveAccess?: boolean;
  isUserLoading: boolean;
  onNavigate: NavigateToPage;
  onOpenGame: (gameMode: GameMode, gameId: number | null, universeId?: string) => void;
  user: UserProfile | null;
}

export function LauncherPage({
  accessToken,
  authError,
  isPremiumLoading = false,
  fullArchiveAccess,
  isUserLoading,
  onNavigate,
  onOpenGame,
  user,
}: LauncherPageProps) {
  const leaderboard = useLeaderboard('got', accessToken, user?.id ?? 'guest');
  // The popup feed skips published announcements that have popups turned off.
  const { data } = useUpdatesResource<{ post: Announcement | null }>('/api/updates/current');

  useEpisodeLadderPreload({
    ready: !isUserLoading && !isPremiumLoading && !leaderboard.isLoading && !!leaderboard.data,
    userId: user?.id, token: accessToken, fullArchiveAccess,
  });

  return (
    <DailyGames post={data?.post} onPlay={mode => onOpenGame(mode, null, 'got')}>
      {authError && <p className="error-copy" role="alert">{authError.message}</p>}
      <MiniLeaderboardCard leaderboard={leaderboard} onViewAll={() => onNavigate('leaderboard')} />
    </DailyGames>
  );
}
