import type { QuotePrompt } from '../types/universeGame';
import { formatShowCode } from './universeAttributes.ts';

export const QUOTE_EPISODE_HINT_LABEL = 'Show / Episode';

export function formatQuoteEpisodeLabel(prompt: QuotePrompt): string {
  const show = formatShowCode(prompt.show);
  const seasonEpisode = `${show ? show + ' \u00b7 ' : ''}S${prompt.seasonNumber} E${prompt.episodeNumber}`;

  return prompt.episodeTitle
    ? `${seasonEpisode} - ${prompt.episodeTitle}`
    : seasonEpisode;
}
