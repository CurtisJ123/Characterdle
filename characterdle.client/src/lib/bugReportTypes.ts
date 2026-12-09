export const bugReportTypes = {
  character: 'Character error',
  quote: 'Quote error',
  episode_ladder: 'Episode Ladder error',
  site: 'Site bug or other issue',
};
export type BugReportKind = keyof typeof bugReportTypes;
