import type { CurrentUniverseGame, QuoteGameData } from '../types/universeGame';

export function buildQuoteGameData(game: CurrentUniverseGame | null): QuoteGameData | null {
  if (!game || !game.quotePrompt) {
    return null;
  }

  const speaker = game.characters.find((character) => character.id === game.quotePrompt?.characterId);
  const speakerShow = speaker?.attributes.show;

  return {
    answerCharacter: speaker ?? game.answerCharacter,
    attributeDefinitions: game.attributeDefinitions,
    characters: game.characters,
    completedGameStats: game.quoteStats ?? {
      averageGuessSampleSize: 0,
      averageGuesses: null,
      playCount: 0,
    },
    gameId: game.id,
    prompt: {
      ...game.quotePrompt,
      // Older GOT quotes can have season and episode numbers without a linked episode.
      show: game.quotePrompt.show ?? (Array.isArray(speakerShow) ? speakerShow[0] : typeof speakerShow === 'string' ? speakerShow : null)
        ?? (game.universeId === 'got' ? 'got' : null),
    },
    universeId: game.universeId,
    universeName: game.universeName,
  };
}
