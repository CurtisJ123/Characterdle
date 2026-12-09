import type { UniverseAttributeDefinition } from '../types/universeGame';

const pairs = [
  { key: 'species-gender', label: 'Identity', keys: ['species', 'gender'] },
  { key: 'status-show', label: 'Status / Show', keys: ['alive', 'show'] },
];

export interface CharacterBoardAttributeEntry {
  definition: UniverseAttributeDefinition;
  index: number;
}

export interface CharacterBoardAttributeGroup {
  entries: CharacterBoardAttributeEntry[];
  key: string;
  kind: 'attribute' | 'split';
  label: string;
}

function normalizeAttributeKey(key: string): string {
  return key.trim().toLowerCase();
}

export function getCharacterBoardAttributeGroups(
  definitions: UniverseAttributeDefinition[],
): CharacterBoardAttributeGroup[] {
  const entries = definitions.map((definition, index) => ({ definition, index }));
  const groups = new Map<number, CharacterBoardAttributeGroup>();
  for (const pair of pairs) {
    const members = pair.keys.map(key => entries.find(e => normalizeAttributeKey(e.definition.key) === key));
    const [top, bottom] = members;
    if (top && bottom) {
      const group: CharacterBoardAttributeGroup = { key: pair.key, label: pair.label, kind: 'split', entries: [top, bottom] };
      groups.set(top.index, group);
      groups.set(bottom.index, group);
    }
  }
  return entries.flatMap<CharacterBoardAttributeGroup>(({ definition, index }) => {
    const group = groups.get(index);
    if (group) return index === Math.min(...group.entries.map(e => e.index)) ? [group] : [];
    return [{
      entries: [{ definition, index }],
      key: definition.key,
      kind: 'attribute' as const,
      label: definition.label,
    }];
  });
}

export function getCharacterBoardAttributeColumnCount(
  definitions: UniverseAttributeDefinition[],
): number {
  return getCharacterBoardAttributeGroups(definitions).length;
}

export function getMobileAttributeLabel(
  definition: UniverseAttributeDefinition,
  label: string,
): string | undefined {
  if (normalizeAttributeKey(definition.key) !== 'house') {
    return undefined;
  }

  return label
    .split(',')
    .map((value) => value.trim().replace(/^House\s+/i, ''))
    .join(', ');
}
