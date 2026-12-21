import { comparePokerHands } from "./poker-evaluator.js";
import type {
  PokerHandEvaluation,
  PotBreakdownEntry,
  PotSlice
} from "./types.js";

export function calculateSidePots(
  contributions: Readonly<Record<string, number>>,
  foldedPlayerIds: ReadonlySet<string>
): PotSlice[] {
  const entries = Object.entries(contributions).filter(([, amount]) => amount > 0);
  if (entries.length === 0) {
    return [];
  }

  const levels = Array.from(new Set(entries.map(([, amount]) => amount))).sort(
    (a, b) => a - b
  );

  const rawSlices: PotSlice[] = [];
  let prevLevel = 0;

  for (const level of levels) {
    const delta = level - prevLevel;
    if (delta <= 0) continue;

    let contributorsAtLevel = 0;
    const eligiblePlayerIds: string[] = [];

    for (const [playerId, amount] of entries) {
      if (amount >= level) {
        contributorsAtLevel += 1;
        if (!foldedPlayerIds.has(playerId)) {
          eligiblePlayerIds.push(playerId);
        }
      }
    }

    const sliceAmount = delta * contributorsAtLevel;
    if (sliceAmount > 0) {
      rawSlices.push({
        amount: sliceAmount,
        eligiblePlayerIds: [...eligiblePlayerIds].sort()
      });
    }

    prevLevel = level;
  }

  // Merge consecutive slices with identical eligible sets
  const merged: PotSlice[] = [];
  for (const slice of rawSlices) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.eligiblePlayerIds.length === slice.eligiblePlayerIds.length &&
      prev.eligiblePlayerIds.every(
        (id, idx) => id === slice.eligiblePlayerIds[idx]
      )
    ) {
      prev.amount += slice.amount;
    } else {
      merged.push({
        amount: slice.amount,
        eligiblePlayerIds: [...slice.eligiblePlayerIds]
      });
    }
  }

  // Fold any dead-money-only slices (zero eligible contenders) into the highest
  // slice that has eligible contenders so chips can never vanish from the table.
  let deadMoneyCarry = 0;
  const resolved: PotSlice[] = [];
  for (const slice of merged) {
    if (slice.eligiblePlayerIds.length === 0) {
      deadMoneyCarry += slice.amount;
    } else {
      resolved.push(slice);
    }
  }
  if (deadMoneyCarry > 0 && resolved.length > 0) {
    resolved[resolved.length - 1]!.amount += deadMoneyCarry;
    return resolved;
  }

  return merged;
}

export function distributeSidePots(
  pots: readonly PotSlice[],
  evaluations: Readonly<Record<string, PokerHandEvaluation>>,
  oddChipSeatOrder: readonly string[]
): {
  payouts: Record<string, number>;
  potBreakdown: PotBreakdownEntry[];
} {
  const payouts: Record<string, number> = {};
  const potBreakdown: PotBreakdownEntry[] = [];

  const seatOrderIndex = new Map<string, number>();
  oddChipSeatOrder.forEach((id, idx) => seatOrderIndex.set(id, idx));

  pots.forEach((pot, potIndex) => {
    const contenders = pot.eligiblePlayerIds.filter(
      (id) => evaluations[id] !== undefined
    );

    if (contenders.length === 0) {
      return;
    }

    let bestEval = evaluations[contenders[0]!]!;
    let winnerIds: string[] = [contenders[0]!];

    for (let i = 1; i < contenders.length; i++) {
      const playerId = contenders[i]!;
      const ev = evaluations[playerId]!;
      const cmp = comparePokerHands(ev, bestEval);
      if (cmp > 0) {
        bestEval = ev;
        winnerIds = [playerId];
      } else if (cmp === 0) {
        winnerIds.push(playerId);
      }
    }

    const orderedWinners = [...winnerIds].sort(
      (a, b) =>
        (seatOrderIndex.get(a) ?? 999) - (seatOrderIndex.get(b) ?? 999)
    );

    const share = Math.floor(pot.amount / orderedWinners.length);
    const remainder = pot.amount - share * orderedWinners.length;

    orderedWinners.forEach((winnerId, idx) => {
      const award = share + (idx < remainder ? 1 : 0);
      payouts[winnerId] = (payouts[winnerId] ?? 0) + award;
    });

    potBreakdown.push({
      potIndex,
      amount: pot.amount,
      winnerIds: orderedWinners,
      handLabel: bestEval.label
    });
  });

  return { payouts, potBreakdown };
}
