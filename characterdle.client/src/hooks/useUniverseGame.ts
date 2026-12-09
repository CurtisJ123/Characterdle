import { useEffect, useState } from 'react';
import { getUniverseGame } from '../services/universeGameApi';
import type { CurrentUniverseGameState } from '../types/universeGame';

export function useUniverseGame(
  universeId: string,
  gameId: number | null,
  accessToken: string | null,
  requestScope: string,
  enabled = true,
) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<CurrentUniverseGameState>({
    data: null,
    error: null,
    isLoading: enabled,
  });

  useEffect(() => {
    if (!enabled) {
      setState({
        data: null,
        error: null,
        isLoading: false,
      });
      return;
    }

    let isMounted = true;

    setState({
      data: null,
      error: null,
      isLoading: true,
    });

    async function loadGame() {
      try {
        const data = await getUniverseGame(universeId, gameId, accessToken, requestScope);

        if (!isMounted) {
          return;
        }

        setState({
          data,
          error: null,
          isLoading: false,
        });
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setState({
          data: null,
          error: error instanceof Error ? error : new Error('Unable to load game data.'),
          isLoading: false,
        });
      }
    }

    void loadGame();

    return () => {
      isMounted = false;
    };
  }, [accessToken, attempt, enabled, gameId, requestScope, universeId]);

  return { ...state, retry: () => setAttempt(n => n + 1) };
}
