import type { CharacterAttribute } from '../types/game';
import type {
  SeriesSeason,
  UniverseAttributeDefinition,
  UniverseAttributeValue,
  UniverseCharacter,
} from '../types/universeGame';

// In-world chronology, not the order in which the shows aired.
const series = [
  { key: 'hotd', label: 'HOTD' },
  { key: 'akotsk', label: 'KOTSK' },
  { key: 'got', label: 'GOT' },
] as const;

export function qualifySeasonAttributes(
  attributes: UniverseCharacter['attributes'],
  show: string | null | undefined,
): UniverseCharacter['attributes'] {
  if (!show) return attributes;
  const result = { ...attributes };
  for (const key of ['debutSeason', 'lastSeason']) {
    const season = attributes[key];
    if (typeof season === 'number') result[key] = { show, season };
  }
  return result;
}

function isSeriesSeason(value: UniverseAttributeValue | undefined): value is SeriesSeason {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function seasonLabel(value: SeriesSeason): string {
  return `${series.find(s => s.key === value.show)?.label ?? value.show} S${value.season}`;
}

export function getCharacterAttributeValue(
  character: UniverseCharacter,
  definition: UniverseAttributeDefinition,
): UniverseAttributeValue | undefined {
  return character.attributes[definition.key];
}

export function formatAttributeValue(
  definition: UniverseAttributeDefinition,
  value: UniverseAttributeValue | undefined,
): string {
  if (definition.kind === 'list') {
    const values = Array.isArray(value)
      ? value.map((item) => String(item).trim()).filter(Boolean)
      : [];

    return values.length > 0
      ? values.join(', ')
      : definition.emptyLabel ?? 'ERROR';
  }

  if (definition.kind === 'boolean') {
    if (typeof value !== 'boolean') {
      return definition.emptyLabel ?? 'ERROR';
    }

    return value
      ? definition.trueLabel ?? 'True'
      : definition.falseLabel ?? 'False';
  }

  if (definition.kind === 'number') {
    if (isSeriesSeason(value)) return seasonLabel(value);
    return typeof value === 'number'
      ? String(value)
      : definition.emptyLabel ?? 'ERROR';
  }

  return typeof value === 'string' && value.trim()
    ? value
    : definition.emptyLabel ?? 'ERROR';
}

export function compareAttributeValue(
  definition: UniverseAttributeDefinition,
  currentValue: UniverseAttributeValue | undefined,
  answerValue: UniverseAttributeValue | undefined,
): CharacterAttribute {
  if (definition.kind === 'list') {
    const currentValues = Array.isArray(currentValue)
      ? currentValue.map((value) => String(value).trim()).filter(Boolean)
      : [];
    const answerValues = Array.isArray(answerValue)
      ? answerValue.map((value) => String(value).trim()).filter(Boolean)
      : [];
    const fallback = definition.emptyLabel ?? 'ERROR';
    const normalizedCurrentValues = currentValues.length > 0 ? currentValues : [fallback];
    const normalizedAnswerValues = answerValues.length > 0 ? answerValues : [fallback];
    const currentSet = new Set(normalizedCurrentValues.map((value) => value.toLowerCase()));
    const answerSet = new Set(normalizedAnswerValues.map((value) => value.toLowerCase()));
    const hasOverlap = normalizedCurrentValues.some((value) => answerSet.has(value.toLowerCase()));
    const isExactMatch =
      currentSet.size === answerSet.size &&
      [...currentSet].every((value) => answerSet.has(value));

    return {
      label: normalizedCurrentValues.join(', '),
      tone: isExactMatch ? 'correct' : hasOverlap ? 'partial' : 'neutral',
    };
  }

  if (definition.kind === 'number') {
    if (isSeriesSeason(currentValue) || isSeriesSeason(answerValue)) {
      const label = formatAttributeValue(definition, currentValue);
      const neutral = { displayVariant: 'season', label, tone: 'neutral' } as const;
      if (!isSeriesSeason(currentValue) || !isSeriesSeason(answerValue)) return neutral;
      const currentEra = series.findIndex(s => s.key === currentValue.show);
      const answerEra = series.findIndex(s => s.key === answerValue.show);
      if (currentEra < 0 || answerEra < 0) return neutral;
      const difference = answerEra - currentEra || answerValue.season - currentValue.season;
      if (difference === 0) return { ...neutral, tone: 'correct' };
      return {
        ...neutral,
        label: `${label}. Answer is ${difference > 0 ? 'later' : 'earlier'}.`,
        indicator: { direction: difference > 0 ? 'up' : 'down', value: label },
      };
    }
    if (typeof currentValue === 'number' && typeof answerValue === 'number') {
      if (currentValue === answerValue) {
        return {
          displayVariant: 'numeric',
          label: String(currentValue),
          tone: 'correct',
        };
      }

      return {
        displayVariant: 'numeric',
        label: currentValue < answerValue
          ? `${currentValue}. Answer is later.`
          : `${currentValue}. Answer is earlier.`,
        indicator: {
          direction: currentValue < answerValue ? 'up' : 'down',
          value: String(currentValue),
        },
        tone: 'neutral',
      };
    }

    return {
      displayVariant: 'numeric',
      label: definition.emptyLabel ?? 'ERROR',
      tone: 'neutral',
    };
  }

  if (definition.kind === 'boolean') {
    if (typeof currentValue !== 'boolean' || typeof answerValue !== 'boolean') {
      return {
        label: definition.emptyLabel ?? 'ERROR',
        tone: 'neutral',
      };
    }

    return {
      label: currentValue
        ? definition.trueLabel ?? 'True'
        : definition.falseLabel ?? 'False',
      tone: currentValue === answerValue ? 'correct' : 'neutral',
    };
  }

  const label = typeof currentValue === 'string' && currentValue.trim()
    ? currentValue
    : definition.emptyLabel ?? 'ERROR';
  const tone =
    typeof currentValue === 'string' &&
    typeof answerValue === 'string' &&
    currentValue === answerValue
      ? 'correct'
      : 'neutral';

  return {
    label,
    tone,
  };
}
