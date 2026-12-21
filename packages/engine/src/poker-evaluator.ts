import type { CardInstance, PokerHandEvaluation } from "./types.js";

const RANK_LABELS_SINGULAR: Record<number, string> = {
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
  10: "Ten",
  11: "Jack",
  12: "Queen",
  13: "King",
  14: "Ace"
};

const RANK_LABELS_PLURAL: Record<number, string> = {
  2: "Twos",
  3: "Threes",
  4: "Fours",
  5: "Fives",
  6: "Sixes",
  7: "Sevens",
  8: "Eights",
  9: "Nines",
  10: "Tens",
  11: "Jacks",
  12: "Queens",
  13: "Kings",
  14: "Aces"
};

export function getPokerRankValue(card: Pick<CardInstance, "rank" | "rankValue">): number {
  switch (card.rank.toUpperCase()) {
    case "A":
      return 14;
    case "K":
      return 13;
    case "Q":
      return 12;
    case "J":
      return 11;
    case "10":
    case "T":
      return 10;
    case "9":
      return 9;
    case "8":
      return 8;
    case "7":
      return 7;
    case "6":
      return 6;
    case "5":
      return 5;
    case "4":
      return 4;
    case "3":
      return 3;
    case "2":
      return 2;
    default:
      return card.rankValue;
  }
}

function singular(rank: number): string {
  return RANK_LABELS_SINGULAR[rank] ?? String(rank);
}

function plural(rank: number): string {
  return RANK_LABELS_PLURAL[rank] ?? `${rank}s`;
}

function findStraightHigh(sortedDescRanks: readonly number[]): number | null {
  const uniqueDesc: number[] = [];
  for (const r of sortedDescRanks) {
    if (uniqueDesc[uniqueDesc.length - 1] !== r) {
      uniqueDesc.push(r);
    }
  }
  if (uniqueDesc.length < 5) {
    return null;
  }

  for (let i = 0; i <= uniqueDesc.length - 5; i++) {
    const start = uniqueDesc[i]!;
    if (
      uniqueDesc[i + 1] === start - 1 &&
      uniqueDesc[i + 2] === start - 2 &&
      uniqueDesc[i + 3] === start - 3 &&
      uniqueDesc[i + 4] === start - 4
    ) {
      return start;
    }
  }

  // Wheel straight: A-2-3-4-5
  if (
    uniqueDesc.includes(14) &&
    uniqueDesc.includes(5) &&
    uniqueDesc.includes(4) &&
    uniqueDesc.includes(3) &&
    uniqueDesc.includes(2)
  ) {
    return 5;
  }

  return null;
}

function compareTiebreakers(
  a: readonly number[],
  b: readonly number[]
): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

export function comparePokerHands(
  a: PokerHandEvaluation,
  b: PokerHandEvaluation
): number {
  if (a.category !== b.category) {
    return a.category - b.category;
  }
  return compareTiebreakers(a.tiebreakers, b.tiebreakers);
}

function evaluateFiveCards(cards: readonly CardInstance[]): PokerHandEvaluation {
  const ranked = cards
    .map((card) => ({ card, rank: getPokerRankValue(card) }))
    .sort((a, b) => b.rank - a.rank);

  const ranksDesc = ranked.map((r) => r.rank);
  const bestFiveCardIds = ranked.map((r) => r.card.instanceId);

  const firstSuit = cards[0]?.suit ?? null;
  const isFlush =
    firstSuit !== null && cards.every((card) => card.suit === firstSuit);
  const straightHigh = findStraightHigh(ranksDesc);

  // Straight Flush / Royal Flush
  if (isFlush && straightHigh !== null) {
    if (straightHigh === 14) {
      return {
        category: 9,
        categoryName: "Royal Flush",
        label: "Royal Flush",
        tiebreakers: [14],
        bestFiveCardIds
      };
    }
    return {
      category: 8,
      categoryName: "Straight Flush",
      label: `Straight Flush, ${singular(straightHigh)}-high`,
      tiebreakers: [straightHigh],
      bestFiveCardIds
    };
  }

  // Group counts
  const counts = new Map<number, number>();
  for (const r of ranksDesc) {
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  const groups = Array.from(counts.entries())
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.rank - a.rank;
    });

  const g0 = groups[0]!;
  const g1 = groups[1];

  // Four of a Kind (handles 2-deck Five of a Kind cleanly too)
  if (g0.count >= 4) {
    const kicker = g1?.rank ?? 0;
    return {
      category: 7,
      categoryName: "Four of a Kind",
      label: `Four of a Kind, ${plural(g0.rank)}`,
      tiebreakers: [g0.rank, kicker],
      bestFiveCardIds
    };
  }

  // Full House
  if (g0.count === 3 && g1 && g1.count >= 2) {
    return {
      category: 6,
      categoryName: "Full House",
      label: `Full House, ${plural(g0.rank)} full of ${plural(g1.rank)}`,
      tiebreakers: [g0.rank, g1.rank],
      bestFiveCardIds
    };
  }

  // Flush
  if (isFlush) {
    return {
      category: 5,
      categoryName: "Flush",
      label: `Flush, ${singular(ranksDesc[0] ?? 0)}-high`,
      tiebreakers: ranksDesc,
      bestFiveCardIds
    };
  }

  // Straight
  if (straightHigh !== null) {
    return {
      category: 4,
      categoryName: "Straight",
      label: `Straight, ${singular(straightHigh)}-high`,
      tiebreakers: [straightHigh],
      bestFiveCardIds
    };
  }

  // Three of a Kind
  if (g0.count === 3) {
    const kickers = groups.slice(1).map((g) => g.rank);
    return {
      category: 3,
      categoryName: "Three of a Kind",
      label: `Three of a Kind, ${plural(g0.rank)}`,
      tiebreakers: [g0.rank, ...kickers],
      bestFiveCardIds
    };
  }

  // Two Pair
  if (g0.count === 2 && g1 && g1.count === 2) {
    const kicker = groups[2]?.rank ?? 0;
    return {
      category: 2,
      categoryName: "Two Pair",
      label: `Two Pair, ${plural(g0.rank)} and ${plural(g1.rank)}`,
      tiebreakers: [g0.rank, g1.rank, kicker],
      bestFiveCardIds
    };
  }

  // One Pair
  if (g0.count === 2) {
    const kickers = groups.slice(1).map((g) => g.rank);
    return {
      category: 1,
      categoryName: "One Pair",
      label: `One Pair, ${plural(g0.rank)}`,
      tiebreakers: [g0.rank, ...kickers],
      bestFiveCardIds
    };
  }

  // High Card
  return {
    category: 0,
    categoryName: "High Card",
    label: `High Card, ${singular(ranksDesc[0] ?? 0)}`,
    tiebreakers: ranksDesc,
    bestFiveCardIds
  };
}

export function evaluateBestPokerHand(
  cards: readonly CardInstance[]
): PokerHandEvaluation {
  if (cards.length < 5) {
    throw new Error(
      `Poker hand evaluation requires at least 5 cards, received ${cards.length}`
    );
  }

  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best: PokerHandEvaluation | null = null;
  const n = cards.length;
  const combo: CardInstance[] = new Array<CardInstance>(5);

  const search = (startIdx: number, depth: number) => {
    if (depth === 5) {
      const candidate = evaluateFiveCards(combo);
      if (best === null || comparePokerHands(candidate, best) > 0) {
        best = candidate;
      }
      return;
    }
    const maxStart = n - (5 - depth);
    for (let i = startIdx; i <= maxStart; i++) {
      combo[depth] = cards[i]!;
      search(i + 1, depth + 1);
    }
  };

  search(0, 0);
  return best!;
}
