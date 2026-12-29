import type { ClimbComboPlayRules, ComboKind, ComboRule } from "./schema.js";
import type { CardInstance, EvaluatedCombo } from "./types.js";

const KIND_SPECIFICITY: Record<ComboKind, number> = {
  straight_flush: 6,
  four_of_a_kind: 5,
  flanked_triple: 4.5,
  straight: 4,
  triple: 3,
  pair: 2,
  single: 1
};

const SUIT_SORT_WEIGHT: Record<string, number> = {
  spades: 0,
  clubs: 1,
  diamonds: 2,
  hearts: 3
};

function findBestFlankedTripleCenterIndex(
  cards: readonly CardInstance[],
  sequenceOrder: readonly string[]
): { centerIndex: number; tripleRank: string; lowRank: string; highRank: string } | null {
  if (cards.length !== 5 || sequenceOrder.length < 3) {
    return null;
  }
  const counts = new Map<string, number>();
  for (const card of cards) {
    if (card.tags.includes("joker")) {
      return null;
    }
    counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  }
  if (counts.size !== 3) {
    return null;
  }
  let tripleRank: string | null = null;
  const singles: string[] = [];
  for (const [rank, count] of counts.entries()) {
    if (count === 3) {
      tripleRank = rank;
    } else if (count === 1) {
      singles.push(rank);
    } else {
      return null;
    }
  }
  if (!tripleRank || singles.length !== 2) {
    return null;
  }
  const [sA, sB] = singles as [string, string];

  let best: { centerIndex: number; tripleRank: string; lowRank: string; highRank: string } | null =
    null;
  for (let centerIdx = 1; centerIdx < sequenceOrder.length - 1; centerIdx++) {
    if (sequenceOrder[centerIdx] !== tripleRank) continue;
    const prevRank = sequenceOrder[centerIdx - 1]!;
    const nextRank = sequenceOrder[centerIdx + 1]!;
    const matchesFlanks =
      (prevRank === sA && nextRank === sB) ||
      (prevRank === sB && nextRank === sA);
    if (!matchesFlanks) continue;
    if (!best || centerIdx > best.centerIndex) {
      best = {
        centerIndex: centerIdx,
        tripleRank,
        lowRank: prevRank,
        highRank: nextRank
      };
    }
  }
  return best;
}

function findBestStraightHighIndex(
  cards: readonly CardInstance[],
  sequenceOrder: readonly string[]
): number | null {
  const len = cards.length;
  if (len === 0 || sequenceOrder.length < len) {
    return null;
  }

  const rankSet = new Set<string>();
  for (const card of cards) {
    if (rankSet.has(card.rank)) {
      return null;
    }
    rankSet.add(card.rank);
  }

  let bestHighIndex: number | null = null;
  for (let start = 0; start <= sequenceOrder.length - len; start++) {
    const windowRanks = new Set<string>();
    let allMatch = true;
    for (let offset = 0; offset < len; offset++) {
      const rank = sequenceOrder[start + offset]!;
      if (!rankSet.has(rank) || windowRanks.has(rank)) {
        allMatch = false;
        break;
      }
      windowRanks.add(rank);
    }

    if (allMatch && windowRanks.size === len) {
      const highIndex = start + len - 1;
      if (bestHighIndex === null || highIndex > bestHighIndex) {
        bestHighIndex = highIndex;
      }
    }
  }

  return bestHighIndex;
}

function matchComboRule(
  cards: readonly CardInstance[],
  rule: ComboRule,
  playRules: ClimbComboPlayRules
): EvaluatedCombo | null {
  const len = cards.length;
  if (len === 0) {
    return null;
  }

  switch (rule.kind) {
    case "single": {
      if (len !== 1) return null;
      const card = cards[0]!;
      return {
        ruleId: rule.id,
        kind: "single",
        overrideTier: rule.overrideTier,
        length: 1,
        compareValue: card.rankValue,
        rank: card.rank,
        suit: card.suit
      };
    }

    case "pair":
    case "triple":
    case "four_of_a_kind": {
      const expectedLen =
        rule.kind === "pair" ? 2 : rule.kind === "triple" ? 3 : 4;
      if (len !== expectedLen) return null;
      const first = cards[0]!;
      for (let i = 0; i < len; i++) {
        const card = cards[i]!;
        if (card.tags.includes("joker")) {
          return null;
        }
        if (i > 0 && card.rank !== first.rank) {
          return null;
        }
      }
      return {
        ruleId: rule.id,
        kind: rule.kind,
        overrideTier: rule.overrideTier,
        length: len,
        compareValue: first.rankValue,
        rank: first.rank,
        suit: null
      };
    }

    case "flanked_triple": {
      const straightRules = playRules.straightRules;
      if (!straightRules) return null;
      const match = findBestFlankedTripleCenterIndex(
        cards,
        straightRules.sequenceOrder
      );
      if (!match) return null;
      return {
        ruleId: rule.id,
        kind: "flanked_triple",
        overrideTier: rule.overrideTier,
        length: 5,
        compareValue: match.centerIndex,
        rank: match.tripleRank,
        suit: null
      };
    }

    case "straight":
    case "straight_flush": {
      const straightRules = playRules.straightRules;
      if (!straightRules) return null;

      const minLength = Math.max(
        rule.minLength ?? straightRules.minLength,
        straightRules.minLength
      );
      if (len < minLength) return null;

      let flushSuit: string | null = null;
      if (rule.kind === "straight_flush") {
        const firstSuit = cards[0]!.suit;
        if (firstSuit === null) return null;
        for (let i = 1; i < len; i++) {
          if (cards[i]!.suit !== firstSuit) {
            return null;
          }
        }
        flushSuit = firstSuit;
      }

      const highIndex = findBestStraightHighIndex(
        cards,
        straightRules.sequenceOrder
      );
      if (highIndex === null) return null;

      return {
        ruleId: rule.id,
        kind: rule.kind,
        overrideTier: rule.overrideTier,
        length: len,
        compareValue: highIndex,
        rank: straightRules.sequenceOrder[highIndex] ?? null,
        suit: flushSuit
      };
    }
  }
}

export function evaluateCombo(
  cards: readonly CardInstance[],
  playRules: ClimbComboPlayRules
): EvaluatedCombo | null {
  if (cards.length === 0) {
    return null;
  }

  const sortedRules = [...playRules.combos].sort((a, b) => {
    if (b.overrideTier !== a.overrideTier) {
      return b.overrideTier - a.overrideTier;
    }
    return KIND_SPECIFICITY[b.kind] - KIND_SPECIFICITY[a.kind];
  });

  for (const rule of sortedRules) {
    const matched = matchComboRule(cards, rule, playRules);
    if (matched) {
      return matched;
    }
  }

  return null;
}

export function orderComboCards(
  cards: readonly CardInstance[],
  combo: EvaluatedCombo | null,
  playRules: ClimbComboPlayRules
): CardInstance[] {
  const compareSuitAndId = (a: CardInstance, b: CardInstance) => {
    const sw =
      (a.suit ? (SUIT_SORT_WEIGHT[a.suit] ?? 10) : 99) -
      (b.suit ? (SUIT_SORT_WEIGHT[b.suit] ?? 10) : 99);
    if (sw !== 0) return sw;
    return a.instanceId.localeCompare(b.instanceId);
  };

  if (cards.length <= 1) {
    return [...cards];
  }

  const seq = playRules.straightRules?.sequenceOrder;
  if (
    combo &&
    seq &&
    (combo.kind === "straight" || combo.kind === "straight_flush")
  ) {
    const len = cards.length;
    const endIdx = combo.compareValue;
    const startIdx = endIdx - len + 1;
    if (startIdx >= 0 && endIdx < seq.length) {
      const remaining = [...cards];
      const ordered: CardInstance[] = [];
      let allFound = true;
      for (let i = startIdx; i <= endIdx; i++) {
        const rank = seq[i]!;
        const idx = remaining.findIndex((c) => c.rank === rank);
        if (idx === -1) {
          allFound = false;
          break;
        }
        ordered.push(remaining.splice(idx, 1)[0]!);
      }
      if (allFound && ordered.length === len) {
        return ordered;
      }
    }
  }

  if (combo && seq && combo.kind === "flanked_triple" && cards.length === 5) {
    const centerIdx = combo.compareValue;
    if (centerIdx >= 1 && centerIdx < seq.length - 1) {
      const lowRank = seq[centerIdx - 1]!;
      const tripleRank = seq[centerIdx]!;
      const highRank = seq[centerIdx + 1]!;
      const lowCard = cards.find((c) => c.rank === lowRank);
      const tripleCards = cards
        .filter((c) => c.rank === tripleRank)
        .sort(compareSuitAndId);
      const highCard = cards.find((c) => c.rank === highRank);
      if (lowCard && highCard && tripleCards.length === 3) {
        return [lowCard, ...tripleCards, highCard];
      }
    }
  }

  return [...cards].sort((a, b) => {
    if (a.rankValue !== b.rankValue) return a.rankValue - b.rankValue;
    return compareSuitAndId(a, b);
  });
}

export function canBeatCombo(
  candidate: EvaluatedCombo,
  current: EvaluatedCombo,
  playRules: ClimbComboPlayRules
): boolean {
  if (candidate.overrideTier > current.overrideTier) {
    return true;
  }
  if (candidate.overrideTier < current.overrideTier) {
    return false;
  }
  if (candidate.kind !== current.kind) {
    const bothStraightsAtSameTier =
      (candidate.kind === "straight" || candidate.kind === "straight_flush") &&
      (current.kind === "straight" || current.kind === "straight_flush");
    if (!bothStraightsAtSameTier) {
      return false;
    }
    const straightRule = playRules.combos.find(
      (item) =>
        item.kind === "straight" && item.overrideTier === current.overrideTier
    );
    const mustMatchLen = straightRule?.mustMatchLength ?? true;
    if (mustMatchLen && candidate.length !== current.length) {
      return false;
    }
    if (straightRule?.overrideComparison === "step_by_one") {
      return candidate.compareValue === current.compareValue + 1;
    }
    return candidate.compareValue > current.compareValue;
  }

  const rule = playRules.combos.find((item) => item.id === candidate.ruleId);
  const comparison = rule?.overrideComparison ?? "strict_length_then_high";
  const mustMatchLength = rule?.mustMatchLength ?? true;

  if (comparison === "step_by_one") {
    if (mustMatchLength && candidate.length !== current.length) {
      return false;
    }
    return candidate.compareValue === current.compareValue + 1;
  }

  if (comparison === "length_then_high") {
    if (candidate.length !== current.length) {
      return candidate.length > current.length;
    }
    return candidate.compareValue > current.compareValue;
  }

  if (mustMatchLength && candidate.length !== current.length) {
    return false;
  }
  return candidate.compareValue > current.compareValue;
}
