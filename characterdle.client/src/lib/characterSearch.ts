import type { UniverseCharacter } from '../types/universeGame';

export interface CharacterSearchMatchResult {
  character: UniverseCharacter | null;
  reason: 'match' | 'not_found' | 'ambiguous';
}

function normalizeSearchValue(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

type SearchableCharacter = Pick<UniverseCharacter, 'displayName' | 'aliases' | 'canGuess'>;

function displayNameStartsWith(character: SearchableCharacter, normalizedQuery: string): boolean {
  return normalizeSearchValue(character.displayName).startsWith(normalizedQuery);
}

function getLastName(character: SearchableCharacter): string | null {
  const nameParts = normalizeSearchValue(character.displayName)
    .split(' ')
    .filter(Boolean);

  if (nameParts.length < 2) {
    return null;
  }

  return nameParts[nameParts.length - 1];
}

function lastNameStartsWith(character: SearchableCharacter, normalizedQuery: string): boolean {
  const lastName = getLastName(character);

  return lastName !== null && lastName.startsWith(normalizedQuery);
}

function aliasStartsWith(character: SearchableCharacter, normalizedQuery: string): boolean {
  return character.aliases.some((alias) => normalizeSearchValue(alias).startsWith(normalizedQuery));
}

export function getOrderedCharacterPrefixMatches<T extends SearchableCharacter>(
  characters: T[],
  query: string,
): T[] {
  const normalizedQuery = normalizeSearchValue(query);

  if (!normalizedQuery) {
    return [];
  }

  const nameMatches: T[] = [];
  const aliasMatches: T[] = [];
  const lastNameMatches: T[] = [];

  for (const character of characters) {
    if (character.canGuess === false) continue;
    if (displayNameStartsWith(character, normalizedQuery)) {
      nameMatches.push(character);
      continue;
    }

    if (aliasStartsWith(character, normalizedQuery)) {
      aliasMatches.push(character);
      continue;
    }

    if (lastNameStartsWith(character, normalizedQuery)) {
      lastNameMatches.push(character);
    }
  }

  return [...nameMatches, ...aliasMatches, ...lastNameMatches];
}

export function resolveCharacterSearch(
  query: string | number,
  characters: UniverseCharacter[],
): CharacterSearchMatchResult {
  characters = characters.filter(character => character.canGuess !== false);
  if (typeof query === 'number') {
    const character = characters.find(c => c.id === query) ?? null;
    return { character, reason: character ? 'match' : 'not_found' };
  }
  const normalizedQuery = normalizeSearchValue(query);

  if (!normalizedQuery) {
    return {
      character: null,
      reason: 'not_found',
    };
  }

  const exactMatches = characters.filter((character) => [
    character.displayName,
    ...character.aliases,
  ].some((value) => normalizeSearchValue(value) === normalizedQuery));

  if (exactMatches.length === 1) {
    return {
      character: exactMatches[0],
      reason: 'match',
    };
  }

  if (exactMatches.length > 1) {
    return {
      character: null,
      reason: 'ambiguous',
    };
  }

  const namePrefixMatches = characters.filter((character) => displayNameStartsWith(character, normalizedQuery));

  if (namePrefixMatches.length === 1) {
    return {
      character: namePrefixMatches[0],
      reason: 'match',
    };
  }

  if (namePrefixMatches.length > 1) {
    return {
      character: null,
      reason: 'ambiguous',
    };
  }

  const aliasPrefixMatches = characters.filter((character) => aliasStartsWith(character, normalizedQuery));

  if (aliasPrefixMatches.length === 1) {
    return {
      character: aliasPrefixMatches[0],
      reason: 'match',
    };
  }

  if (aliasPrefixMatches.length > 1) {
    return {
      character: null,
      reason: 'ambiguous',
    };
  }

  const lastNamePrefixMatches = characters.filter((character) => lastNameStartsWith(character, normalizedQuery));

  if (lastNamePrefixMatches.length === 1) {
    return {
      character: lastNamePrefixMatches[0],
      reason: 'match',
    };
  }

  return {
    character: null,
    reason: lastNamePrefixMatches.length > 1 ? 'ambiguous' : 'not_found',
  };
}

export function getSuggestedCharacterGuess(query: string, availableCharacters: UniverseCharacter[]): string | number {
  const [first, ...rest] = getOrderedCharacterPrefixMatches(availableCharacters, query);
  if (!first) return query;
  // A typed shared name is not an explicit choice between portraits.
  if (rest.some(c => normalizeSearchValue(c.displayName) === normalizeSearchValue(first.displayName))) return first.displayName;
  return first.id;
}
