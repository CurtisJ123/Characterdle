import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

let createElement;
let renderToStaticMarkup;
let RouteLink;
let GameAction;
let PreviousGamesGrid;
let ArchivePremiumOffer;
let PremiumPage;
let LeaderboardTable;
let LeaderboardHero;
let LeaderboardPage;
let EpisodeLadderLeaderboardTable;
let EpisodeLadderLeaderboardView;
let GameResultPanel;
let QuoteGameBoard;
let SiteHeader;
let DeferredContent;
let HistoryEduIcon;
let EpisodeLadderPortrait;
let EpisodeLadderView;
let CharacterGamePage;
let UniverseContext;
let LauncherPage;
let PublicPage;
let ProfilePage;
let createProfileFixture;
let withGuestLadderDayProgress;
let storeLadderProgress;
const noop = () => {};
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

before(async () => {
  const bundle = await build({
    configFile: false, envFile: false, publicDir: false, logLevel: 'error',
    plugins: [react(), {
      name: 'offline-navigation-tests',
      enforce: 'pre',
      // These render-only tests must not initialize an auth client or contact a database.
      resolveId(source) {
        if (/(^|\/)supabase(?:\.ts)?$/.test(source)) return '\0test-supabase';
        if (source.endsWith('/hooks/useAuth')) return '\0test-auth';
        if (source.endsWith('/hooks/useUniverseGameResults')) return '\0test-game-results';
      },
      load(id) {
        if (id === '\0test-supabase') return 'export const supabase = {};';
        if (id === '\0test-auth') return 'export const useAuth = () => globalThis.navigationTestAuth ?? ({ user: null, session: null });';
        if (id === '\0test-game-results') return 'export const useUniverseGameResults = () => ({ data: globalThis.navigationTestResults ?? [] });';
      },
    }],
    ssr: { target: 'webworker', noExternal: true, resolve: { conditions: ['workerd', 'module', 'production'] } },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: { ssr: 'tests/fixtures/navigation.ts', write: false },
  });
  const entry = bundle.output.find(item => item.type === 'chunk' && item.isEntry);
  ({ createElement, renderToStaticMarkup, RouteLink, GameAction, PreviousGamesGrid, ArchivePremiumOffer, PremiumPage, LeaderboardTable, LeaderboardHero, LeaderboardPage, EpisodeLadderLeaderboardTable, EpisodeLadderLeaderboardView, GameResultPanel, QuoteGameBoard, SiteHeader, DeferredContent, HistoryEduIcon, EpisodeLadderPortrait, EpisodeLadderView, CharacterGamePage, UniverseContext, LauncherPage, PublicPage, ProfilePage, createProfileFixture, withGuestLadderDayProgress, storeLadderProgress }
    = await import(`data:text/javascript;base64,${Buffer.from(`${entry.code}\n//# sourceURL=navigation-test-bundle.mjs`).toString('base64')}`));
});

const ladderRow = (overrides = {}) => ({
  userId: 'player', rank: 1, displayName: 'A Player', avatarUrl: null, showSupporterBadge: true,
  totalPoints: 100, daysPlayed: 2, pointsPerDay: 50, isCurrentUser: false, ...overrides,
});

function renderProfile(profile, overrides = {}) {
  globalThis.navigationTestAuth = { isAuthenticated: true, session: { access_token: 'fixture' }, user: null };
  try {
    return render(ProfilePage, { profile, isProfileLoading: false, profileError: null,
      isPremiumUser: false, showSupporterBadge: false, onAuthNavigate: noop, onNavigate: noop, ...overrides });
  } finally {
    delete globalThis.navigationTestAuth;
  }
}

test('profile shows all-mode totals and separate Episode Ladder points and rank', () => {
  const html = renderProfile(createProfileFixture());
  assert.match(html, /Total Wins<\/span><strong>7<\/strong>/);
  assert.match(html, /Total Plays<\/span><strong>10<\/strong>/);
  assert.match(html, /Avg Attempts<\/span><strong>2\.4<\/strong>/);
  assert.match(html, /Character \+ Quote rank #3/);
  const ladder = html.slice(html.indexOf('aria-label="Episode Ladder statistics"'), html.indexOf('Recent results'));
  assert.match(ladder, /points leaderboard">#2<\/span>/);
  for (const [label, value] of Object.entries({ 'Total Points': '56', 'Points / Day': '28.00',
    Wins: '4', Plays: '5', Losses: '1', Completion: '8.0%', 'Avg Attempts': '2.0', 'Days Played': '2' })) {
    assert.ok(ladder.includes(`<dt>${label}</dt><dd>${value}</dd>`));
  }
  assert.doesNotMatch(ladder, /Avg Hints/);
});

test('profile recent results identify all Ladder difficulties and show zero points for losses without hints', () => {
  const html = renderProfile(createProfileFixture());
  const rows = html.match(/<article class="profile-result-row">.*?<\/article>/g);
  assert.equal(rows.length, 8);
  for (const [index, difficulty] of ['Impossible', 'Expert', 'Hard', 'Medium', 'Easy'].entries()) {
    assert.ok(rows[index].includes(`- ${difficulty}`));
    assert.doesNotMatch(rows[index], /hints|guesses/);
  }
  assert.match(rows[0], /1 attempt<\/span><span>30 points/);
  assert.match(rows[2], /is-lost">Lost<\/span><span>4 attempts<\/span><span>0 points/);
  assert.match(rows[5], /Quote #9/);
  assert.match(rows[5], /2 guesses<\/span><span>0 hints/);
  assert.match(rows[6], /6 guesses<\/span><span>1 hint/);
  assert.match(rows[7], /12 guesses<\/span><span>2 hints/);
});

test('profile displays clean-win totals without excluding hinted completions from plays and history', () => {
  const html = renderProfile(createProfileFixture());
  const character = html.slice(html.indexOf('<h3>Character</h3>'), html.indexOf('<h3>Quote</h3>'));
  assert.match(character, /Wins<\/dt><dd>2<\/dd>/);
  assert.match(character, /Plays<\/dt><dd>4<\/dd>/);
  assert.match(character, /Losses<\/dt><dd>1<\/dd>/);
  assert.match(character, /Avg Guess<\/dt><dd>4\.0<\/dd>/);
  assert.match(html, /title="Wins without hints across all modes\."/);
  assert.match(html, /title="Average guesses or order checks on wins without hints across all modes\."/);
  assert.match(html, /12 guesses<\/span><span>2 hints/);
});

test('profile handles empty Ladder history and older API responses without invented results', () => {
  const profile = createProfileFixture();
  profile.episodeLadder = null;
  profile.recentResults = [];
  const html = renderProfile(profile);
  assert.match(html, /Episode Ladder statistics/);
  assert.match(html, /Total Points<\/dt><dd>0<\/dd>/);
  assert.match(html, /points leaderboard">Unranked/);
  assert.match(html, /No games yet/);
  delete profile.episodeLadder;
  assert.equal(renderProfile(profile), html);
  assert.doesNotMatch(renderProfile({ ...profile, universeId: 'other' }), /Episode Ladder statistics/);
});

test('profile loading and error states remain visible with Ladder stats', () => {
  const loading = renderProfile(null, { isProfileLoading: true });
  assert.match(loading, /profile-results-placeholder/);
  assert.doesNotMatch(loading, /No games yet/);
  const error = renderProfile(createProfileFixture(), { profileError: new Error('offline') });
  assert.match(error, /Unable to load profile/);
  assert.match(error, /Total Points<\/dt><dd>56<\/dd>/);
});

test('Streaks is the first leaderboard tab and the default visible leaderboard', () => {
  const html = renderToStaticMarkup(createElement(UniverseContext.Provider,
    { value: { selectedUniverse: { id: 'got', title: 'Game of Thrones' } } }, createElement(LeaderboardPage)));
  assert.match(html, /aria-label="Leaderboard mode"><button class="is-active" type="button">Streaks<\/button><button class="" type="button">Character<\/button><button class="" type="button">Quote<\/button><button class="" type="button">Episode Ladder<\/button>/);
  assert.match(html, /Streak Overview/);
  assert.match(html, /Current Streak/);
  assert.doesNotMatch(html, /Episode Ladder Overview/);
});

test('champion avatar uses the player photo and keeps initials and empty-state fallbacks', () => {
  const props = { displayName: 'A Player', avatarUrl: '/images/avatars/champion.webp', stats: [], children: null };
  const photo = render(LeaderboardHero, props);
  assert.match(photo, /user-avatar--hero champion-avatar/);
  assert.match(photo, /<img src="\/images\/avatars\/champion.webp" alt=""/);
  assert.doesNotMatch(photo, /user-avatar__initials/);
  const initials = render(LeaderboardHero, { ...props, avatarUrl: null });
  assert.match(initials, /class="user-avatar__initials">AP</);
  assert.doesNotMatch(initials, /<img/);
  const empty = render(LeaderboardHero, { ...props, displayName: null, avatarUrl: null });
  assert.match(empty, /No ranked players yet/);
  assert.match(empty, /class="user-avatar__initials">--</);
});

test('Episode Ladder champion photo belongs to the top player, not the signed-in player', () => {
  const top = ladderRow({ avatarUrl: '/images/avatars/champion.webp' });
  const currentUser = ladderRow({ userId: 'me', rank: 2, avatarUrl: '/images/avatars/me.webp' });
  const data = { overview: { playerCount: 2, totalPoints: 200, daysPlayed: 4, pointsPerDay: 50 }, rows: [top, currentUser], currentUser };
  const html = render(EpisodeLadderLeaderboardView, { data, loading: false, error: null, onRetry: noop });
  const hero = html.slice(html.indexOf('champion-avatar-shell'), html.indexOf('champion-copy'));
  assert.match(hero, /src="\/images\/avatars\/champion.webp"/);
  assert.doesNotMatch(hero, /me.webp/);
});

test('Ladder leaderboard preserves backend ranks, integer points, averages, zero scores and premium avatars', () => {
  const html = render(EpisodeLadderLeaderboardTable, { rows: [
    ladderRow(), ladderRow({ userId: 'tied', rank: 1, displayName: 'Tied Player', pointsPerDay: 33.33, daysPlayed: 3 }),
    ladderRow({ userId: 'loss', rank: 2, totalPoints: 0, pointsPerDay: 0, daysPlayed: 1, isCurrentUser: true }),
  ] });
  for (const label of ['Total Points', 'Points per Day', 'Days Played']) assert.ok(html.includes(label));
  assert.equal((html.match(/class="rank-medal" role="cell">1</g) ?? []).length, 2);
  assert.match(html, />50\.00</);
  assert.match(html, />33\.33</);
  assert.match(html, />0\.00</);
  assert.match(html, /user-avatar--leaderboard is-premium/);
  assert.match(html, /is-current-user/);
  assert.doesNotMatch(html, /Character Wins|Avg\. Guesses|Attempts/);
});

test('Ladder leaderboard keeps personal standings in the shared table without extra panels or duplicate rows', () => {
  const top = ladderRow();
  const me = ladderRow({ userId: 'me', displayName: 'My Standing', rank: 72, isCurrentUser: true });
  const data = { overview: { playerCount: 80, totalPoints: 900, daysPlayed: 60, pointsPerDay: 15 }, rows: [top], currentUser: me };
  const html = render(EpisodeLadderLeaderboardView, { data, loading: false, error: null, onRetry: noop });
  assert.match(html, /Your Episode Ladder Standing/);
  assert.match(html, /class="rank-medal" role="cell">72</);
  assert.equal((html.match(/role="table"/g) ?? []).length, 1);
  assert.equal((html.match(/>My Standing</g) ?? []).length, 1);
  assert.match(html, /user-avatar--hero champion-avatar/);
  assert.match(html, /class="user-avatar__initials">AP</);
  assert.equal((html.match(/class="champion-stat-card"/g) ?? []).length, 3);
  assert.equal((html.match(/class="metric-row"/g) ?? []).length, 3);
  assert.doesNotMatch(html, /ladder-leaderboard|card-kicker|Up to 100 points/);
  const inTop = render(EpisodeLadderLeaderboardView, { data: { ...data, rows: [top, me] }, loading: false, error: null, onRetry: noop });
  assert.equal(inTop, html);
});

test('Ladder leaderboard safely renders names and distinguishes empty, loading, and error states', () => {
  const row = ladderRow({ displayName: '<script>alert(1)</script>' });
  assert.doesNotMatch(render(EpisodeLadderLeaderboardTable, { rows: [row] }), /<script>/);
  const data = { overview: { playerCount: 0, totalPoints: 0, daysPlayed: 0, pointsPerDay: 0 }, rows: [], currentUser: null };
  assert.match(render(EpisodeLadderLeaderboardView, { data, loading: false, error: null, onRetry: noop }), /No entries yet/);
  assert.doesNotMatch(render(EpisodeLadderLeaderboardView, { data, loading: true, error: null, onRetry: noop }), /No entries yet/);
  assert.match(render(EpisodeLadderLeaderboardView, { data: null, loading: false, error: 'Unavailable', onRetry: noop }), /Try again/);
});

test('interactive and prerendered home pages share three daily game cards with catalog examples', () => {
  const interactive = render(LauncherPage, { accessToken: null, authError: null,
    isUserLoading: false, onNavigate: noop, onOpenGame: noop, user: null });
  const prerendered = render(PublicPage, { route: { page: 'launcher', universeId: 'got', gameMode: 'character', gameId: null, authMode: 'login' } });
  for (const html of [interactive, prerendered]) {
    const games = html.match(/<nav[^>]*aria-label="Daily games"[^>]*>(.*?)<\/nav>/s)?.[1] ?? '';
    assert.deepEqual([...games.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
      ['/got', '/got/game/quote', '/got/game/episode_ladder']);
    assert.match(games, /prequels\/hotd\/daemon-targaryen\.webp.*Daemon.*Targaryen, City Watch.*HOTD/);
    assert.match(games, /prequels\/akotsk\/duncan-the-tall\.webp.*Dunk.*Lowborn.*KOTSK/);
    assert.match(games, /GOTCharacterImages\/tywin-lannister\.webp.*Tywin.*Lannister.*GOT/);
    assert.match(games, /You know nothing,<br\s*\/>Jon Snow\./);
    assert.match(games, /Bran and Meera reach Castle Black\./);
    assert.match(games, /Theon meets Jon on Dragonstone\./);
    assert.match(games, /Jon leaves Winterfell for Dragonstone\./);
    assert.doesNotMatch(html, /Choose Your Universe|Coming soon|Under Construction|home-clue/);
  }
  assert.match(interactive, /aria-pressed="true">Streaks/);
  assert.match(interactive, /aria-pressed="false">Wins/);
  assert.doesNotMatch(interactive, /Latest announcement/);
});

function ladderProps(status = 'playing', difficulty = 1, random = false) {
  const order = status === 'won' ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1];
  const lockedPositions = status === 'won' ? [0, 1, 2, 3, 4] : [2];
  const game = {
    gameId: 93, difficulty, dateTime: '2026-06-01T04:00:00Z', maxAttempts: 4, status,
    initialOrder: [5, 4, 3, 2, 1], lockedPositions, solution: null,
    attempts: Array.from({ length: status === 'lost' ? 4 : 1 }, () => ({
      order, feedback: order.map((_, index) => lockedPositions.includes(index) ? 'correct' : 'incorrect'),
    })),
    events: [1, 2, 3, 4, 5].map(id => ({ id, description: `Event ${id}`, portraitUrl: null, characterName: null,
      episode: status === 'won' || id === 3 ? { seasonNumber: 2, episodeNumber: id, title: `Episode title ${id}` } : null,
    })),
  };
  return {
    selectedGameId: 93, selectedDifficulty: difficulty, premiumAccess: { practiceMode: true },
    onNavigate: noop, onOpenGame: noop, onOpenHistory: noop, onOpenRandomGame: noop,
    onSelectDifficulty: noop, onStartCheckout: noop, onNextRandomGame: random ? noop : undefined,
    ladder: { game, order, difficulties: ['won', 'pending', 'pending', 'pending', 'pending'],
      setOrder: noop, loading: false, submitting: false, error: null, locked: false, submit: noop, retry: noop },
  };
}

test('Ladder puts the game number in its title and only shows earned episode feedback', () => {
  const html = render(EpisodeLadderView, ladderProps());
  assert.match(html, /<p class="eyebrow">Game of Thrones<\/p><h1>Episode Ladder #93<\/h1>/);
  assert.match(html, /<span class="ladder-feedback">Season 2, Episode 3: Episode title 3<\/span>/);
  assert.equal((html.match(/class="ladder-feedback"/g) ?? []).length, 1);
  assert.match(html, /1 \/ 5 correct/);
  assert.match(html, /<i class="is-correct"><\/i>Correct<\/span>/);
  assert.doesNotMatch(html, /Five events\. Four attempts|Farther away|5 locked|Episode title [1245]/);
  assert.match(html, /href="\/got\/game\/character\/93"/);
  assert.match(html, /href="\/got\/game\/quote\/93"/);
});

for (const status of ['won', 'lost']) {
  test(`a ${status} Ladder has only the next difficulty action, not a result panel or daily replay`, () => {
    const html = render(EpisodeLadderView, ladderProps(status));
    assert.match(html, /class="ladder-completion-actions"><button[^>]+>Play Medium<\/button><\/div>/);
    assert.doesNotMatch(html, /ladder-result|ladder-solution|Check order|Play Character|Next Random Game/);
    const finalLevel = render(EpisodeLadderView, ladderProps(status, 5));
    assert.doesNotMatch(finalLevel, /ladder-completion-actions|Play undefined|Check order/);
  });
}

test('random Ladder retains the next practice round and the current-game back arrow', () => {
  const html = render(EpisodeLadderView, ladderProps('won', 5, true));
  assert.match(html, /class="game-top-actions"/);
  assert.match(html, /class="game-mode-links"/);
  assert.match(html, /Next Random Game/);
  assert.match(html, /class="current-game-icon"/);
  assert.match(html, /href="\/got\/game\/episode_ladder"/);
  assert.match(html, /href="\/got\/random\/quote"/);
  assert.match(html, /<h1>Random Episode Ladder<\/h1>/);
});

function renderLadderAsPlayer(props, signedIn = true) {
  globalThis.navigationTestAuth = signedIn ? { user: { id: 'comment-player' }, session: { access_token: 'test-token' } } : null;
  try { return render(EpisodeLadderView, props); }
  finally { delete globalThis.navigationTestAuth; }
}

test('Ladder comments stay hidden until every difficulty is completed, not just the selected one', () => {
  for (let missing = 0; missing < 5; missing++) {
    for (const status of ['pending', 'playing', undefined]) {
      const props = ladderProps('won');
      props.ladder.difficulties = Array(5).fill('won');
      props.ladder.difficulties[missing] = status;
      assert.doesNotMatch(renderLadderAsPlayer(props), /class="game-comments /);
    }
  }
  const props = ladderProps('won');
  props.ladder.difficulties = [];
  assert.doesNotMatch(renderLadderAsPlayer(props), /class="game-comments /);
});

test('all five completed difficulties unlock one daily discussion from every difficulty, including losses', () => {
  for (const statuses of [Array(5).fill('won'), Array(5).fill('lost'), ['won', 'lost', 'won', 'lost', 'won']]) {
    for (const selectedGameId of [null, 93]) {
      for (let difficulty = 1; difficulty <= 5; difficulty++) {
        const props = ladderProps(statuses[difficulty - 1], difficulty);
        props.selectedGameId = selectedGameId;
        props.ladder.difficulties = statuses;
        const html = renderLadderAsPlayer(props);
        assert.equal((html.match(/class="game-comments /g) ?? []).length, 1);
      }
    }
  }
});

test('guests, random practice and locked Ladder pages do not expose the daily discussion', () => {
  const props = ladderProps('won');
  props.ladder.difficulties = Array(5).fill('won');
  assert.doesNotMatch(renderLadderAsPlayer(props, false), /class="game-comments /);
  props.onNextRandomGame = noop;
  assert.doesNotMatch(renderLadderAsPlayer(props), /class="game-comments /);
  props.onNextRandomGame = undefined;
  props.ladder.locked = true;
  assert.doesNotMatch(renderLadderAsPlayer(props), /class="game-comments /);
});

test('Ladder displays current difficulty points before completion and updates them alongside the day total', () => {
  for (const selectedGameId of [null, 93]) {
    const props = ladderProps('playing', 4);
    props.selectedGameId = selectedGameId;
    props.ladder.game.difficultyPoints = [8, 12, 0, 0, 0];
    const playing = render(EpisodeLadderView, props);
    assert.match(playing, /<dt>Day total<\/dt><dd>20<span> \/ 100 pts<\/span>/);
    assert.match(playing, /<dt>Expert<\/dt><dd>0<span> \/ 25 pts<\/span>/);
    props.ladder.game.status = 'won';
    props.ladder.game.difficultyPoints[3] = 20;
    const won = render(EpisodeLadderView, props);
    assert.match(won, /<dt>Day total<\/dt><dd>40<span> \/ 100 pts<\/span>/);
    assert.match(won, /<dt>Expert<\/dt><dd>20<span> \/ 25 pts<\/span>/);
    props.ladder.game.status = 'lost';
    props.ladder.game.difficultyPoints[3] = 0;
    const lost = render(EpisodeLadderView, props);
    assert.match(lost, /<dt>Expert<\/dt><dd>0<span> \/ 25 pts<\/span>/);
    assert.match(lost, /<dt>Day total<\/dt><dd>20<span> \/ 100 pts<\/span>/);
  }
});

test('every unstarted Ladder difficulty displays zero points and its maximum', () => {
  const labels = ['Easy', 'Medium', 'Hard', 'Expert', 'Impossible'];
  const maximums = [10, 15, 20, 25, 30];
  for (let difficulty = 1; difficulty <= 5; difficulty++) {
    const props = ladderProps('playing', difficulty);
    props.ladder.game.attempts = [];
    props.ladder.game.difficultyPoints = [0, 0, 0, 0, 0];
    const html = render(EpisodeLadderView, props);
    assert.match(html, new RegExp(`<dt>${labels[difficulty - 1]}</dt><dd>0<span> / ${maximums[difficulty - 1]} pts</span>`));
  }
});

test('random practice and older API responses never display a misleading day total', () => {
  const props = ladderProps('won', 5, true);
  props.ladder.game.difficultyPoints = [10, 15, 20, 25, 30];
  assert.doesNotMatch(render(EpisodeLadderView, props), /class="ladder-points"/);
  props.onNextRandomGame = undefined;
  props.ladder.game.difficultyPoints = undefined;
  assert.doesNotMatch(render(EpisodeLadderView, props), /class="ladder-points"/);
});

test('guest day points restore from local progress and never mix days or signed-in accounts', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
  } });
  try {
    storeLadderProgress('guest', ladderProps('won', 1).ladder.game);
    storeLadderProgress('guest', ladderProps('lost', 2).ladder.game);
    storeLadderProgress('user:someone', ladderProps('won', 3).ladder.game);
    const next = ladderProps('won', 4).ladder.game;
    next.attempts = [next.attempts[0], next.attempts[0]];
    assert.deepEqual(withGuestLadderDayProgress(next).difficultyPoints, [10, 0, 0, 15, 0]);
    assert.deepEqual(withGuestLadderDayProgress({ ...next, gameId: 94 }).difficultyPoints, [0, 0, 0, 15, 0]);
    storeLadderProgress('guest', next);
    const restored = withGuestLadderDayProgress(ladderProps('won', 1).ladder.game);
    assert.deepEqual(restored.difficultyPoints, [10, 0, 0, 15, 0]);
    assert.deepEqual(restored.difficulties, ['won', 'lost', 'pending', 'won', 'pending']);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage blocked'); } });
    assert.deepEqual(withGuestLadderDayProgress(next).difficultyPoints, [0, 0, 0, 15, 0]);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('episode titles render as text rather than executable markup', () => {
  const props = ladderProps();
  props.ladder.game.events[2].episode.title = '<script>alert(1)</script>';
  const html = render(EpisodeLadderView, props);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

for (const mode of ['character', 'quote']) {
  for (const variant of ['archive', 'random']) {
    test(`${mode} ${variant} groups mode links for the shared toolbar and retains correct destinations`, () => {
      const html = renderToStaticMarkup(createElement(UniverseContext.Provider,
        { value: { selectedUniverse: { id: 'got', title: 'Game of Thrones' } } },
        createElement(CharacterGamePage, {
          selectedGameMode: mode, selectedGameId: variant === 'archive' ? 93 : null,
          gameVariant: variant, currentStreak: 0, premiumAccess: { practiceMode: true },
          gameStateOverride: { data: null, error: null, isLoading: false },
          onNavigate: noop, onOpenGame: noop, onOpenHistory: noop, onOpenRandomGame: noop, onStreakUpdated: noop,
        })));
      assert.match(html, /<nav class="game-top-actions" aria-label="Game modes">/);
      assert.match(html, /class="game-mode-links"/);
      assert.match(html, /<p class="eyebrow">Game of Thrones<\/p>/);
      assert.doesNotMatch(html, /Universe:/);
      if (variant === 'archive') {
        assert.match(html, /href="\/got\/game\/episode_ladder\/93"/);
        assert.match(html, new RegExp(`href="/got/game/${mode === 'character' ? 'quote' : 'character'}/93"`));
      } else {
        assert.match(html, /class="current-game-icon"/);
        assert.doesNotMatch(html, /episode-ladder-button/);
        assert.match(html, new RegExp(`href="${mode === 'character' ? '/got' : '/got/game/quote'}"`));
      }
    });
  }
}

test('Ladder events without a character reserve a portrait slot with a decorative question mark', () => {
  const html = render(EpisodeLadderPortrait, { event: { characterName: null, portraitUrl: null } });
  assert.match(html, /<span class="ladder-portrait"><svg class="history-avatar ladder-portrait-placeholder"/);
  assert.match(html, /viewBox="0 0 52 68" aria-hidden="true" focusable="false"/);
  assert.match(html, /<path[^>]+stroke="#c5a158"/);
  assert.doesNotMatch(html, /<img|undefined|src=/);
});

test('Ladder events with characters retain their existing portrait rendering', () => {
  const html = render(EpisodeLadderPortrait, { event: { characterName: 'Jon Snow', portraitUrl: '/images/GOTCharacterImages/jon-snow.webp' } });
  assert.match(html, /<span class="ladder-portrait"><img class="history-avatar"/);
  assert.match(html, /src="\/images\/GOTCharacterImages\/jon-snow.webp"/);
  assert.doesNotMatch(html, /ladder-portrait-placeholder/);
});

test('the empty-game icon is decorative inline SVG without an icon font dependency', () => {
  const html = render(HistoryEduIcon, { className: 'empty-guess-state-mark' });
  assert.match(html, /<svg class="empty-guess-state-mark"/);
  assert.match(html, /viewBox="0 -960 960 960"/);
  assert.match(html, /fill="currentColor"/);
  assert.match(html, /aria-hidden="true" focusable="false"/);
  assert.match(html, /<path d="M320-160/);
  assert.doesNotMatch(html, /<text|<use|href=|material-symbols|history_edu/);
});

test('deferred content adds no visible placeholder while a child is loading', () => {
  const pending = new Promise(() => {});
  const PendingContent = () => { throw pending; };
  const html = render(DeferredContent, { children: createElement(PendingContent) });
  assert.equal(html.replace(/<!--[\s\S]*?-->/g, ''), '');
});

test('deferred content renders loaded children normally', () => {
  const html = render(DeferredContent, { children: createElement('div', { role: 'dialog' }, 'Settings') });
  assert.match(html, /<div role="dialog">Settings<\/div>/);
});

test('route links expose href, label, and existing styling without JavaScript', () => {
  const html = render(RouteLink, { href: '/got', className: 'primary-button', children: 'Play', onNavigate: noop });
  assert.match(html, /<a class="route-link primary-button" href="\/got">Play<\/a>/);
});

test('random regeneration actions remain buttons while page actions become links', () => {
  assert.match(render(GameAction, { className: 'primary-button', children: 'Another Random Game', onClick: noop }), /<button[^>]+type="button"/);
  assert.match(render(GameAction, { className: 'primary-button', children: 'Play Quote', href: '/got/game/quote/50', onClick: noop }), /<a[^>]+href="\/got\/game\/quote\/50"/);
});

test('Episode Ladder archive keeps its own links and does not promise Character/Quote replays', () => {
  const html = render(PreviousGamesGrid, {
    accessibleGameCount: 100, currentGameId: 50, gameMode: 'episode_ladder',
    games: [50, 49].map(id => ({ id, dateTime: '2026-09-20T00:00:00Z' })),
    gameOutcomes: new Map([[50, 'won'], [49, 'lost']]), onOpenGame: noop,
    universeTitle: 'Game of Thrones', universeId: 'got',
  });
  assert.match(html, /href="\/got\/game\/episode_ladder"/);
  assert.match(html, /href="\/got\/game\/episode_ladder\/49"/);
  assert.match(html, /Finished without solving/);
  assert.doesNotMatch(html, /30 days|Gave up|without hints/);
});

for (const gameMode of ['character', 'quote']) {
  test(`Ladder table uses identical markup to ${gameMode}, changing only its labels and stats`, () => {
    const row = ladderRow({ isCurrentUser: true });
    const regular = render(LeaderboardTable, { mode: gameMode,
      rows: [{ ...row, wins: 100, averageGuesses: 50, plays: 2 }] });
    const ladder = render(EpisodeLadderLeaderboardTable, { rows: [row] });
    const normalizedLadder = ladder
      .replace('aria-label="Episode Ladder leaderboard"', 'aria-label="Global leaderboard"')
      .replace('Total Points', gameMode === 'quote' ? 'Quote Wins' : 'Character Wins')
      .replace('Points per Day', 'Avg. Guesses')
      .replace('Days Played', 'Attempts')
      .replace('>50.00<', '>50<');
    assert.equal(normalizedLadder, regular);
  });

  test(`${gameMode} leaderboard labels plays as Attempts without changing the displayed count`, () => {
    const html = render(LeaderboardTable, {
      mode: gameMode,
      rows: [{ userId: 'test-player', displayName: 'Test Player', avatarUrl: null,
        rank: 1, wins: 3, averageGuesses: 2, plays: 7, isCurrentUser: false, showSupporterBadge: false }],
    });
    assert.match(html, /<span role="columnheader">Attempts<\/span>/);
    assert.doesNotMatch(html, /<span role="columnheader">Plays<\/span>/);
    assert.match(html, /<strong role="cell">7<\/strong>/);
  });

  test(`${gameMode} archive distinguishes hinted wins without changing tile destinations`, () => {
    const html = render(PreviousGamesGrid, {
      accessibleGameCount: 100, currentGameId: 50, gameMode,
      games: [50, 49, 48, 47].map(id => ({ id, dateTime: '2026-09-20T00:00:00Z' })),
      gameOutcomes: new Map([[50, 'won-with-hints'], [49, 'won'], [48, 'lost'], [47, 'pending']]),
      onOpenGame: noop, universeTitle: 'Game of Thrones', universeId: 'got',
    });
    assert.match(html, /class="[^"]*is-hinted-win/);
    assert.match(html, /Solved with hints\. Replay available 30 days after completion\./);
    for (const state of ['is-completed', 'is-given-up', 'is-pending']) assert.ok(html.includes(state));
    assert.equal((html.match(/<a /g) ?? []).length, 4);
  });

  test(`${gameMode} archive exposes only playable tiles as links`, () => {
    const html = render(PreviousGamesGrid, {
      accessibleGameCount: 1, currentGameId: 50, gameMode,
      games: [50, 49, 48].map(id => ({ id, dateTime: '2026-09-20T00:00:00Z' })),
      gameOutcomes: new Map(), onOpenGame: noop, universeTitle: 'Game of Thrones', universeId: 'got',
    });
    assert.ok(html.includes(`href="${gameMode === 'quote' ? '/got/game/quote' : '/got'}"`));
    assert.ok(html.includes(`href="/got/game/${gameMode}/49"`));
    assert.equal((html.match(/<a /g) ?? []).length, 2);
    assert.match(html, /<button[^>]+is-locked[^>]+disabled=""/);
    assert.ok(!html.includes(`href="/got/game/${gameMode}/48"`));
  });
}

test('premium archive access keeps every tile available as a link', () => {
  const html = render(PreviousGamesGrid, {
    accessibleGameCount: Number.MAX_SAFE_INTEGER, currentGameId: 50, gameMode: 'character',
    games: [50, 49, 48].map(id => ({ id, dateTime: '2026-09-20T00:00:00Z' })),
    gameOutcomes: new Map(), onOpenGame: noop, universeTitle: 'Game of Thrones', universeId: 'got',
  });
  assert.equal((html.match(/<a /g) ?? []).length, 3);
  assert.ok(!html.includes('<button'));
});

for (const days of [undefined, 0, 3, 7]) {
  test(`header and archive trial copy respects eligible trial days: ${days}`, () => {
    const header = render(SiteHeader, {
      currentPage: 'history', currentGameMode: 'character', universeId: 'got', currentStreak: 0,
      isAuthenticated: true, isPremiumLoading: false, isPremiumActive: false, isPremiumUser: false,
      monthlyTrialDays: days, onNavigate: noop, onAuthNavigate: noop,
    });
    const offer = render(ArchivePremiumOffer, { isAuthenticated: true, monthlyTrialDays: days ?? 0, onUpgrade: noop });
    assert.match(header, /Go Premium/);
    assert.match(offer, /Unlock with Premium/);
    for (const html of [header, offer]) {
      assert.match(html, /href="\/premium"/);
      if (days > 0) {
        assert.match(html, /Start Free Trial/);
        assert.doesNotMatch(html, /50¢/);
      } else {
        assert.match(html, /50¢/);
        assert.doesNotMatch(html, /Start Free Trial/);
      }
    }
    if (days > 0) assert.match(offer, new RegExp(`<strong>${days} days<`));
  });
}

test('guest archive offer advertises the three-day trial without any pricing', () => {
  for (const monthlyTrialDays of [0, 3, 7]) {
    const html = render(ArchivePremiumOffer, { isAuthenticated: false, monthlyTrialDays, onUpgrade: noop });
    assert.match(html, /free 3-day trial/);
    assert.match(html, /Start Free Trial/);
    assert.match(html, /href="\/premium"/);
    assert.doesNotMatch(html, /50\u00a2|\$|a week|billed annually|after trial|check your free trial eligibility/);
  }
});

for (const gameMode of ['character', 'quote', 'episode_ladder']) {
  for (const accessibleGameCount of [0, 1, 3, Number.MAX_SAFE_INTEGER]) {
    test(`${gameMode} archive renders one separate overlay for locked games (access ${accessibleGameCount})`, () => {
      const html = render(PreviousGamesGrid, {
        accessibleGameCount, currentGameId: 50, gameMode,
        games: [50, 49, 48, 47, 46, 45].map(id => ({ id, dateTime: '2026-09-20T00:00:00Z' })),
        gameOutcomes: new Map(), onOpenGame: noop, universeTitle: 'Game of Thrones', universeId: 'got',
        premiumOffer: createElement(ArchivePremiumOffer, { isAuthenticated: true, monthlyTrialDays: 3, onUpgrade: noop }),
      });
      const locked = Math.max(0, 5 - accessibleGameCount);
      assert.equal((html.match(/aria-label="Unlock the archive with Premium"/g) ?? []).length, locked ? 1 : 0);
      assert.equal((html.match(/class="archive-premium-overlay"/g) ?? []).length, locked ? 1 : 0);
      assert.equal((html.match(/disabled=""/g) ?? []).length, locked);
      if (locked) {
        assert.match(html, /<\/button><\/div><div class="archive-premium-overlay"><aside/);
      }
    });
  }
}

test('premium page does not promise trials to returning or loading accounts', () => {
  for (const [trialDays, loading, active] of [[3, false, false], [0, false, false], [3, true, false], [3, false, true]]) {
    const html = render(PremiumPage, {
      isAuthenticated: true, isPremiumLoading: loading,
      premiumAccess: { isPremium: active, monthlyTrialDays: trialDays },
      onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
    });
    if (trialDays > 0 && !loading && !active) assert.match(html, /3-day free trial|Start Free Trial/);
    else assert.doesNotMatch(html, /free trial|Start Free Trial/i);
  }
});

test('premium pricing has one action per plan and puts the savings on the yearly plan', () => {
  const html = render(PremiumPage, {
    isAuthenticated: true, isPremiumLoading: false,
    premiumAccess: { isPremium: false, monthlyTrialDays: 3 },
    onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
  });
  assert.equal((html.match(/premium-plan-button/g) ?? []).length, 2);
  assert.equal((html.match(/Start Free Trial/g) ?? []).length, 1);
  assert.match(html, /class="premium-plan-card is-featured" aria-labelledby="premium-yearly-title"/);
  assert.match(html, /class="premium-savings-badge">50% OFF/);
  assert.match(html, /<s>\$47\.88<\/s> compared with 12 monthly payments/);
  assert.match(html, /Billed \$23\.99 annually/);
  assert.match(html, /Free for 3 days, then \$3\.99\/month/);
  assert.equal((html.match(/<details class="premium-details-section">/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<details[^>]+open|Upgrade the way you play|ad-free/i);
});

test('premium page never shows trial copy to guests or accounts without eligibility data', () => {
  for (const [authenticated, access] of [[false, null], [false, { monthlyTrialDays: 3 }], [true, null], [true, {}]]) {
    const html = render(PremiumPage, {
      isAuthenticated: authenticated, isPremiumLoading: false, premiumAccess: access,
      onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
    });
    assert.doesNotMatch(html, /free trial|free for|days free/i);
    assert.match(html, /Choose Monthly/);
    assert.match(html, /Choose Yearly/);
  }
});

test('premium page disables purchases during eligibility loading and for active subscribers', () => {
  for (const [loading, active] of [[true, false], [false, true]]) {
    const html = render(PremiumPage, {
      isAuthenticated: true, isPremiumLoading: loading,
      premiumAccess: { isPremium: active, monthlyTrialDays: 3 },
      onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
    });
    assert.equal((html.match(/premium-plan-button"[^>]+disabled=""/g) ?? []).length, 2);
    assert.doesNotMatch(html, /free trial/i);
    if (active) assert.match(html, /Manage Billing/);
    else assert.match(html, /Checking your subscription/);
  }
});

test('premium account status keeps scheduled cancellation information', () => {
  const html = render(PremiumPage, {
    isAuthenticated: true, isPremiumLoading: false,
    premiumAccess: { isPremium: true, cancelAt: '2026-12-01T12:00:00Z' },
    onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
  });
  assert.match(html, /Premium is active until/);
  assert.match(html, /Your subscription will not renew/);
  assert.match(html, /Manage Billing/);
});

for (const [monthly, yearly, authenticated, loading, active] of [
  [3, 3, true, false, false], [0, 3, true, false, false], [3, 0, true, false, false],
  [7, 14, true, false, false], [0, 0, true, false, false],
  [3, 3, false, false, false], [3, 3, true, true, false], [3, 3, true, false, true],
]) {
  test(`Premium trial text is plan-specific (${monthly}/${yearly}, auth ${authenticated}, loading ${loading}, active ${active})`, () => {
    const html = render(PremiumPage, {
      isAuthenticated: authenticated, isPremiumLoading: loading,
      premiumAccess: { isPremium: active, monthlyTrialDays: monthly, yearlyTrialDays: yearly },
      onAuthNavigate: noop, onNavigate: noop, onStartCheckout: noop, onOpenBillingPortal: noop,
    });
    const canOffer = authenticated && !loading && !active;
    const monthCard = html.match(/<article[^>]+aria-labelledby="premium-monthly-title">(.*?)<\/article>/s)[1];
    const yearCard = html.match(/<article[^>]+aria-labelledby="premium-yearly-title">(.*?)<\/article>/s)[1];
    assert.equal(monthCard.includes('Start Free Trial'), canOffer && monthly > 0);
    assert.equal(yearCard.includes('Start Free Trial'), canOffer && yearly > 0);
    assert.match(yearCard, /50% OFF/);
    if (canOffer && yearly > 0) {
      assert.match(yearCard, new RegExp(`${yearly}-day free trial`));
      assert.match(yearCard, /then \$23\.99\/year/);
      assert.match(html, new RegExp(`Yearly includes a ${yearly}-day free trial`));
    }
    if (!canOffer || !(monthly > 0 || yearly > 0)) assert.doesNotMatch(html, /free trial|free for/i);
  });
}

test('header and archive can offer a yearly-only trial without promising monthly trial pricing', () => {
  const header = render(SiteHeader, {
    currentPage: 'history', currentGameMode: 'character', universeId: 'got', currentStreak: 0,
    isAuthenticated: true, isPremiumLoading: false, isPremiumActive: false, isPremiumUser: false,
    monthlyTrialDays: 0, yearlyTrialDays: 3, onNavigate: noop, onAuthNavigate: noop,
  });
  const offer = render(ArchivePremiumOffer, {
    isAuthenticated: true, monthlyTrialDays: 0, yearlyTrialDays: 3, onUpgrade: noop,
  });
  assert.match(header, /Start Free Trial/);
  assert.match(offer, /Start Free Trial/);
  assert.match(offer, /\$23\.99\/year after trial/);
  assert.doesNotMatch(offer, /\$3\.99|50\u00a2/);
});

test('header hides the upgrade offer while loading or already Premium', () => {
  for (const [loading, active] of [[true, false], [false, true]]) {
    const html = render(SiteHeader, {
      currentPage: 'history', currentGameMode: 'character', universeId: 'got', currentStreak: 0,
      isAuthenticated: true, isPremiumLoading: loading, isPremiumActive: active, isPremiumUser: active,
      monthlyTrialDays: 3, onNavigate: noop, onAuthNavigate: noop,
    });
    assert.doesNotMatch(html, /Start Free Trial|Go Premium/);
  }
});

for (const status of ['won', 'lost']) {
  test(`${status} character results link to the matching quote and leaderboard`, () => {
    const html = render(GameResultPanel, {
      status, answerName: 'Preview', averageGuesses: 3, guessCount: 3, hintCount: 0, playCount: 1,
      primaryActionLabel: 'Play Quote', primaryActionHref: '/got/game/quote/50', onPrimaryAction: noop,
      secondaryActionLabel: 'Leaderboard', secondaryActionHref: '/got/leaderboard', onSecondaryAction: noop,
    });
    assert.match(html, /<a[^>]+href="\/got\/game\/quote\/50"/);
    assert.match(html, /<a[^>]+href="\/got\/leaderboard"/);
  });
}

test('quote results use the shared result styling for an Episode Ladder link', () => {
  const html = render(QuoteGameBoard, {
    status: 'won', answerName: 'Preview', completedGameStats: { averageGuesses: 2, playCount: 1 },
    currentStreak: 0, gameId: 50, guessCount: 2, hintCount: 0, rows: [], quoteText: 'Preview',
    universeId: 'got', universeName: 'Game of Thrones', showShareButton: false,
    primaryActionLabel: 'Play Episode Ladder', primaryActionHref: '/got/game/episode_ladder/50', onPrimaryAction: noop,
    onViewLeaderboard: noop,
  });
  assert.match(html, /<a[^>]+class="[^"]*primary-button[^"]*"[^>]+href="\/got\/game\/episode_ladder\/50"[^>]*>Play Episode Ladder<\/a>/);
});

for (const status of ['won', 'lost']) {
  for (const gameId of [null, 50]) {
    test(`${status} ${gameId === null ? 'daily' : 'archive'} Quote completion offers the matching Episode Ladder and leaderboard`, () => {
      const answer = { id: 1, displayName: 'Preview', aliases: [], attributes: {}, portraitUrl: null };
      const game = { id: 50, universeId: 'got', universeName: 'Game of Thrones',
        dateTime: new Date().toISOString(), answerCharacter: answer, characters: [answer], attributeDefinitions: [],
        characterStats: { averageGuesses: 1, averageGuessSampleSize: 1, playCount: 1 }, quoteStats: null,
        quotePrompt: { id: 'quote', characterId: 1, text: 'Preview', seasonNumber: 1, episodeNumber: 1 } };
      globalThis.navigationTestResults = [{ gameId: 50, universeId: 'got', mode: 'quote', status,
        guessCount: 2, hintCount: status === 'lost' ? 1 : 0, completedAt: new Date().toISOString() }];
      try {
        const html = renderToStaticMarkup(createElement(UniverseContext.Provider,
          { value: { selectedUniverse: { id: 'got', title: 'Game of Thrones' } } },
          createElement(CharacterGamePage, { selectedGameMode: 'quote', selectedGameId: gameId,
            currentStreak: 0, premiumAccess: { practiceMode: true },
            gameStateOverride: { data: game, error: null, isLoading: false },
            onNavigate: noop, onOpenGame: noop, onOpenHistory: noop, onOpenRandomGame: noop, onStreakUpdated: noop })));
        const result = html.slice(html.indexOf('data-result-panel="true"'));
        const destination = `/got/game/episode_ladder${gameId === null ? '' : `/${gameId}`}`;
        assert.match(result, new RegExp(`<a[^>]+class="[^"]*primary-button[^"]*"[^>]+href="${destination}"[^>]*>Play Episode Ladder</a>`));
        assert.match(result, /href="\/got\/leaderboard"[^>]*>Leaderboard<\/a>/);
        assert.doesNotMatch(result, /Play Character Game/);
      } finally {
        delete globalThis.navigationTestResults;
      }
    });
  }
}

test('header links preserve archive mode and Updates remains a popup button', () => {
  const html = render(SiteHeader, {
    currentPage: 'game', currentGameMode: 'quote', universeId: 'got', currentStreak: 0,
    isAuthenticated: false, isPremiumLoading: false, isPremiumActive: false, isPremiumUser: false,
    onNavigate: noop, onAuthNavigate: noop,
  });
  assert.match(html, /<a[^>]+href="\/home"/);
  assert.match(html, /<a[^>]+href="\/got\/archive\/quote"/);
  assert.match(html, /<a[^>]+href="\/got\/leaderboard"/);
  assert.match(html, /<button class="updates-header-button"[^>]+aria-haspopup="dialog"/);
});

test('Ladder random entry uses the shared dice, label, and corner premium badge', () => {
  const props = ladderProps();
  props.premiumAccess.practiceMode = false;
  const html = render(EpisodeLadderView, props);
  assert.match(html, /random-game-button is-locked/);
  for (const className of ['random-game-icon-wrap', 'random-game-icon', 'random-game-label', 'random-game-lock']) {
    assert.ok(html.includes(`class="${className}"`));
  }
  assert.match(html, /Requires Premium/);
  assert.doesNotMatch(html, /ladder-random-entry|ladder-dice-lock/);
});

for (const authenticated of [false, true]) {
  test(`mobile header has a closed accessible menu and ${authenticated ? 'one' : 'no'} streak control`, () => {
    const html = render(SiteHeader, {
      currentPage: 'game', currentGameMode: 'episode_ladder', universeId: 'got', currentStreak: 12,
      isAuthenticated: authenticated, isPremiumLoading: false, isPremiumActive: false, isPremiumUser: false,
      isAdmin: authenticated, userDisplayName: authenticated ? 'Test Player' : undefined,
      onNavigate: noop, onAuthNavigate: noop,
    });
    assert.match(html, /aria-label="Open navigation menu" aria-expanded="false" aria-controls="([^"]+)"/);
    assert.match(html, /class="mobile-header-menu" id="[^"]+" hidden=""/);
    assert.match(html, /aria-label="Mobile navigation"/);
    assert.match(html, /href="\/got\/archive\/episode_ladder"/);
    assert.equal((html.match(/class="streak-badge"/g) ?? []).length, authenticated ? 1 : 0);
    if (authenticated) {
      assert.match(html, /mobile-profile-link/);
      assert.ok(html.indexOf('mobile-profile-link') < html.indexOf('aria-label="Mobile navigation"'));
      assert.equal((html.match(/class="route-link mobile-profile-link"/g) ?? []).length, 1);
      assert.match(html, /class="mobile-profile-copy"><strong>Test Player<\/strong><small>View Profile<\/small>/);
      assert.match(html, /aria-label="12 day current streak\. View streak progress\."/);
      assert.match(html, /href="\/admin"/);
      assert.match(html, />Settings<\/button>/);
      assert.match(html, /class="logout-button"[^>]*>Log out <svg class="logout-icon"[^>]*width="16" height="16"[^>]*stroke="#9c2c2c"[^>]*aria-hidden="true"[^>]*focusable="false"/);
    } else {
      assert.doesNotMatch(html, /mobile-profile-link/);
      assert.doesNotMatch(html, /logout-icon/);
      assert.match(html, />Log in<\/button>/);
      assert.match(html, />Sign up<\/button>/);
    }
  });
}
