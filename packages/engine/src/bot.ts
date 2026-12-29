import { getBlackjackCardPoints } from "./blackjack-engine.js";
import { evaluateCombo } from "./combos.js";
import { cardHasEffect } from "./effects.js";
import { evaluateBestPokerHand, getPokerRankValue } from "./poker-evaluator.js";
import { computePokerBuyInBounds } from "./poker-engine.js";
import { getEligibleHighReturnCards, validateIntent } from "./reducer.js";
import type { ClimbComboPlayRules, GameDefinition } from "./schema.js";
import type {
  CardInstance,
  EvaluatedCombo,
  MatchState,
  PlayerIntent
} from "./types.js";

export type BotDifficulty = "casual" | "standard";

export interface ChooseBotIntentOptions {
  difficulty?: BotDifficulty | undefined;
}

interface CandidatePlay {
  cards: CardInstance[];
  intent: Extract<PlayerIntent, { type: "play_cards" }>;
  combo: EvaluatedCombo | null;
}

function pickPreferredDeclaration(
  remainingHand: readonly CardInstance[],
  target: "color" | "suit",
  definition: GameDefinition
): string {
  const counts = new Map<string, number>();
  for (const card of remainingHand) {
    const val = target === "color" ? card.color : card.suit;
    if (val) {
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
  }

  let bestValue: string | null = null;
  let bestCount = -1;
  for (const [val, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestValue = val;
    }
  }
  if (bestValue) {
    return bestValue;
  }

  for (const card of definition.deck.cards) {
    const val = target === "color" ? card.color : card.suit;
    if (val) {
      return val;
    }
  }

  return target === "color" ? "red" : "spades";
}

function buildPlayIntent(
  botPlayerId: string,
  cards: readonly CardInstance[],
  hand: readonly CardInstance[],
  definition: GameDefinition
): Extract<PlayerIntent, { type: "play_cards" }> {
  const cardIds = cards.map((c) => c.instanceId);
  const playedSet = new Set(cardIds);
  const remaining = hand.filter((c) => !playedSet.has(c.instanceId));

  const intent: Extract<PlayerIntent, { type: "play_cards" }> = {
    type: "play_cards",
    playerId: botPlayerId,
    cardIds
  };

  let declareTarget: "color" | "suit" | null = null;
  for (const card of cards) {
    const chooseEffect = card.effects.find((e) => e.type === "choose_suit");
    if (chooseEffect?.type === "choose_suit") {
      declareTarget = chooseEffect.target;
      break;
    }
  }

  if (
    declareTarget === null &&
    definition.playRules.mode === "match_top" &&
    definition.playRules.mustDeclareOnWild !== "none" &&
    cards.some((c) => cardHasEffect(c, "wild"))
  ) {
    declareTarget = definition.playRules.mustDeclareOnWild;
  }

  if (declareTarget === "color") {
    intent.declaredColor = pickPreferredDeclaration(
      remaining,
      "color",
      definition
    );
  } else if (declareTarget === "suit") {
    intent.declaredSuit = pickPreferredDeclaration(
      remaining,
      "suit",
      definition
    );
  }

  return intent;
}

function chooseExchangeIntent(
  state: MatchState,
  botPlayerId: string,
  hand: readonly CardInstance[],
  difficulty: BotDifficulty
): PlayerIntent | null {
  const exchange = state.pendingExchanges.find(
    (ex) =>
      (ex.step === "low_gives_highest" && ex.lowPlayerId === botPlayerId) ||
      (ex.step === "high_returns_any" && ex.highPlayerId === botPlayerId)
  );
  if (!exchange) {
    return null;
  }

  if (exchange.step === "low_gives_highest") {
    const highest = [...hand]
      .sort((a, b) => {
        if (b.rankValue !== a.rankValue) return b.rankValue - a.rankValue;
        return a.instanceId.localeCompare(b.instanceId);
      })
      .slice(0, exchange.count)
      .map((c) => c.instanceId);
    const intent: PlayerIntent = {
      type: "exchange_cards",
      playerId: botPlayerId,
      cardIds: highest
    };
    return validateIntent(state, intent).valid ? intent : null;
  }

  // high_returns_any
  const eligibleCards = getEligibleHighReturnCards(
    hand,
    exchange.count,
    exchange.highGivesMaxRankValue
  );
  const rankCounts = new Map<string, number>();
  for (const card of hand) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
  }

  const ordered = [...eligibleCards].sort((a, b) => {
    if (difficulty === "standard") {
      const aPaired = (rankCounts.get(a.rank) ?? 1) > 1 ? 1 : 0;
      const bPaired = (rankCounts.get(b.rank) ?? 1) > 1 ? 1 : 0;
      if (aPaired !== bPaired) return aPaired - bPaired;
    }
    if (a.rankValue !== b.rankValue) return a.rankValue - b.rankValue;
    return a.instanceId.localeCompare(b.instanceId);
  });

  const chosen = ordered.slice(0, exchange.count).map((c) => c.instanceId);
  const intent: PlayerIntent = {
    type: "exchange_cards",
    playerId: botPlayerId,
    cardIds: chosen
  };
  return validateIntent(state, intent).valid ? intent : null;
}

function isTeammate(
  state: MatchState,
  playerAId: string,
  playerBId: string | null
): boolean {
  if (!playerBId || playerAId === playerBId) return false;
  if ((state.teams?.length ?? 0) < 2) return false;
  const a = state.players.find((p) => p.playerId === playerAId);
  const b = state.players.find((p) => p.playerId === playerBId);
  return Boolean(a?.teamId && b?.teamId && a.teamId === b.teamId);
}

function getNextActivePlayerId(
  state: MatchState,
  fromPlayerId: string
): string | null {
  const idx = state.players.findIndex((p) => p.playerId === fromPlayerId);
  if (idx < 0 || state.players.length <= 1) return null;
  let cur = idx;
  for (let i = 0; i < state.players.length; i++) {
    cur = (cur + state.direction + state.players.length) % state.players.length;
    const candidate = state.players[cur];
    if (
      candidate &&
      candidate.finishedPlacement === null &&
      candidate.playerId !== fromPlayerId
    ) {
      return candidate.playerId;
    }
  }
  return null;
}

function getMinOpponentHandCount(
  state: MatchState,
  botPlayerId: string
): number {
  let minCount = 999;
  for (const player of state.players) {
    if (
      player.playerId !== botPlayerId &&
      !isTeammate(state, botPlayerId, player.playerId) &&
      player.finishedPlacement === null &&
      player.hand.length < minCount
    ) {
      minCount = player.hand.length;
    }
  }
  return minCount;
}

function generateClimbCandidates(
  hand: readonly CardInstance[],
  playRules: ClimbComboPlayRules,
  requiredTemplateId: string | null,
  activeTrickCombo: EvaluatedCombo | null
): CardInstance[][] {
  const results: CardInstance[][] = [];
  const seenKeys = new Set<string>();

  const pushCandidate = (cards: CardInstance[]) => {
    if (cards.length === 0) return;
    const key = cards
      .map((c) => c.instanceId)
      .sort()
      .join("|");
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(cards);
  };

  const enabledKinds = new Set(playRules.combos.map((c) => c.kind));

  // 1. Singles
  if (enabledKinds.has("single")) {
    for (const card of hand) {
      pushCandidate([card]);
    }
  }

  // 2. Pairs, Triples, Four-of-a-Kind
  const byRank = new Map<string, CardInstance[]>();
  for (const card of hand) {
    const list = byRank.get(card.rank) ?? [];
    list.push(card);
    byRank.set(card.rank, list);
  }

  const rankCounts = new Map<string, number>();
  for (const [rank, group] of byRank.entries()) {
    rankCounts.set(rank, group.length);
    group.sort((a, b) => {
      if (requiredTemplateId) {
        const aReq = a.templateId === requiredTemplateId ? 0 : 1;
        const bReq = b.templateId === requiredTemplateId ? 0 : 1;
        if (aReq !== bReq) return aReq - bReq;
      }
      return a.instanceId.localeCompare(b.instanceId);
    });

    if (enabledKinds.has("pair") && group.length >= 2) {
      pushCandidate(group.slice(0, 2));
    }
    if (enabledKinds.has("triple") && group.length >= 3) {
      pushCandidate(group.slice(0, 3));
    }
    if (enabledKinds.has("four_of_a_kind") && group.length >= 4) {
      pushCandidate(group.slice(0, 4));
    }
  }

  // 3. Straights and Straight Flushes
  const straightRules = playRules.straightRules;
  if (
    straightRules &&
    (enabledKinds.has("straight") || enabledKinds.has("straight_flush"))
  ) {
    const seq = straightRules.sequenceOrder;
    const minStraightLen = Math.max(2, straightRules.minLength);
    const maxLen = Math.min(seq.length, hand.length);

    if (enabledKinds.has("flanked_triple")) {
      const seq = straightRules.sequenceOrder;
      const flankedRule = playRules.combos.find((r) => r.kind === "flanked_triple");
      const isStepByOne = flankedRule?.overrideComparison === "step_by_one";
      for (let centerIdx = 1; centerIdx < seq.length - 1; centerIdx++) {
        if (
          activeTrickCombo &&
          activeTrickCombo.kind === "flanked_triple" &&
          isStepByOne &&
          centerIdx !== activeTrickCombo.compareValue + 1
        ) {
          continue;
        }
        const lowRank = seq[centerIdx - 1]!;
        const tripleRank = seq[centerIdx]!;
        const highRank = seq[centerIdx + 1]!;
        const lowGroup = byRank.get(lowRank)?.filter((c) => !c.tags.includes("joker"));
        const tripleGroup = byRank.get(tripleRank)?.filter((c) => !c.tags.includes("joker"));
        const highGroup = byRank.get(highRank)?.filter((c) => !c.tags.includes("joker"));
        if (
          !lowGroup?.length ||
          !highGroup?.length ||
          !tripleGroup ||
          tripleGroup.length < 3
        ) {
          continue;
        }
        const lowCard =
          (requiredTemplateId
            ? lowGroup.find((c) => c.templateId === requiredTemplateId)
            : undefined) ?? lowGroup[0]!;
        const highCard =
          (requiredTemplateId
            ? highGroup.find((c) => c.templateId === requiredTemplateId)
            : undefined) ?? highGroup[0]!;
        const tripleCards = tripleGroup.slice(0, 3);
        pushCandidate([lowCard, ...tripleCards, highCard]);
      }
    }

    if (enabledKinds.has("straight")) {
      const buildStraightWindows = (
        len: number,
        start: number,
        preferUnsuited: boolean
      ): CardInstance[] | null => {
        const windowCards: CardInstance[] = [];
        const usedRanks = new Set<string>();
        const suitCounts = new Map<string, number>();

        for (let offset = 0; offset < len; offset++) {
          const rank = seq[start + offset]!;
          if (usedRanks.has(rank)) return null;
          const group = byRank.get(rank);
          if (!group || group.length === 0) return null;

          let chosen: CardInstance | undefined;
          if (requiredTemplateId) {
            chosen = group.find((c) => c.templateId === requiredTemplateId);
          }
          if (!chosen && preferUnsuited && group.length > 1) {
            // Pick a suit less represented in this window so we also generate unsuited straights
            chosen = [...group].sort(
              (a, b) =>
                (suitCounts.get(a.suit ?? "") ?? 0) -
                (suitCounts.get(b.suit ?? "") ?? 0)
            )[0];
          }
          if (!chosen) chosen = group[0]!;

          usedRanks.add(rank);
          if (chosen.suit) {
            suitCounts.set(chosen.suit, (suitCounts.get(chosen.suit) ?? 0) + 1);
          }
          windowCards.push(chosen);
        }
        return windowCards;
      };

      const straightRule = playRules.combos.find((r) => r.kind === "straight");
      const mustMatchLen = straightRule?.mustMatchLength ?? true;
      const straightIsStepByOne = straightRule?.overrideComparison === "step_by_one";
      const candidateLengths: number[] = [];
      if (
        activeTrickCombo &&
        (activeTrickCombo.kind === "straight" ||
          activeTrickCombo.kind === "straight_flush") &&
        mustMatchLen &&
        activeTrickCombo.length >= minStraightLen &&
        activeTrickCombo.length <= maxLen
      ) {
        candidateLengths.push(activeTrickCombo.length);
      } else {
        for (let len = minStraightLen; len <= maxLen; len++) {
          candidateLengths.push(len);
        }
      }

      for (const len of candidateLengths) {
        for (let start = 0; start <= seq.length - len; start++) {
          const highIndex = start + len - 1;
          if (
            activeTrickCombo &&
            activeTrickCombo.kind === "straight" &&
            straightIsStepByOne &&
            activeTrickCombo.length === len &&
            highIndex !== activeTrickCombo.compareValue + 1
          ) {
            continue;
          }
          const standardWin = buildStraightWindows(len, start, false);
          if (standardWin) pushCandidate(standardWin);
          const unsuitedWin = buildStraightWindows(len, start, true);
          if (unsuitedWin) pushCandidate(unsuitedWin);
        }
      }
    }

    if (enabledKinds.has("straight_flush")) {
      const bySuit = new Map<string, Map<string, CardInstance>>();
      for (const card of hand) {
        if (!card.suit) continue;
        let suitRanks = bySuit.get(card.suit);
        if (!suitRanks) {
          suitRanks = new Map<string, CardInstance>();
          bySuit.set(card.suit, suitRanks);
        }
        if (
          !suitRanks.has(card.rank) ||
          (requiredTemplateId && card.templateId === requiredTemplateId)
        ) {
          suitRanks.set(card.rank, card);
        }
      }

      for (const suitRanks of bySuit.values()) {
        const suitMax = Math.min(seq.length, suitRanks.size);
        for (let len = minStraightLen; len <= suitMax; len++) {
          for (let start = 0; start <= seq.length - len; start++) {
            const windowCards: CardInstance[] = [];
            const usedRanks = new Set<string>();
            let complete = true;
            for (let offset = 0; offset < len; offset++) {
              const rank = seq[start + offset]!;
              if (usedRanks.has(rank)) {
                complete = false;
                break;
              }
              const card = suitRanks.get(rank);
              if (!card) {
                complete = false;
                break;
              }
              usedRanks.add(rank);
              windowCards.push(card);
            }
            if (complete) {
              pushCandidate(windowCards);
            }
          }
        }
      }
    }
  }

  return results;
}

function chooseClimbComboIntent(
  state: MatchState,
  botPlayerId: string,
  hand: readonly CardInstance[],
  playRules: ClimbComboPlayRules,
  difficulty: BotDifficulty
): PlayerIntent | null {
  const firstLeader = state.definition.turnOrder.firstRoundLeader;
  const requiredTemplateId =
    state.roundNumber === 1 &&
    state.roundTurnNumber === 0 &&
    firstLeader.mode === "card_holder" &&
    firstLeader.mustIncludeCard &&
    hand.some((c) => c.templateId === firstLeader.cardTemplateId)
      ? firstLeader.cardTemplateId
      : null;

  const rawCandidates = generateClimbCandidates(
    hand,
    playRules,
    requiredTemplateId,
    state.activeTrick.combo
  );

  const validPlays: CandidatePlay[] = [];
  for (const cards of rawCandidates) {
    const intent = buildPlayIntent(botPlayerId, cards, hand, state.definition);
    if (!validateIntent(state, intent).valid) {
      continue;
    }
    const combo = evaluateCombo(cards, playRules);
    if (!combo) continue;
    validPlays.push({ cards, intent, combo });
  }

  const winningPlay = validPlays.find((p) => p.cards.length === hand.length);
  if (winningPlay) {
    return winningPlay.intent;
  }

  const passIntent: PlayerIntent = { type: "pass", playerId: botPlayerId };
  const canPass = validateIntent(state, passIntent).valid;
  const drawIntent: PlayerIntent = { type: "draw_card", playerId: botPlayerId };
  const canDraw = validateIntent(state, drawIntent).valid;

  const currentCombo = state.activeTrick.combo;
  const minOpponentHand = getMinOpponentHandCount(state, botPlayerId);

  // Teammate-aware standard AI: avoid overtaking partner unless an opponent is dangerously low
  if (
    difficulty === "standard" &&
    currentCombo !== null &&
    canPass &&
    minOpponentHand > 2 &&
    isTeammate(state, botPlayerId, state.activeTrick.lastPlayedBy)
  ) {
    return passIntent;
  }

  if (currentCombo === null) {
    // Leading a fresh trick
    const nonBombs = validPlays.filter((p) => (p.combo?.overrideTier ?? 0) === 0);
    const pool = nonBombs.length > 0 ? nonBombs : validPlays;
    if (pool.length > 0) {
      const sorted = [...pool].sort((a, b) => {
        const comboA = a.combo!;
        const comboB = b.combo!;
        if (difficulty === "standard") {
          const aHasClear = a.cards.some((c) => cardHasEffect(c, "clear_pile"));
          const bHasClear = b.cards.some((c) => cardHasEffect(c, "clear_pile"));
          // Preserve clear_pile cards (e.g. 2s in President) when leading early
          const clearPenaltyA = aHasClear && hand.length > 3 ? 12 : 0;
          const clearPenaltyB = bHasClear && hand.length > 3 ? 12 : 0;
          // Prefer shedding multi-card non-bomb combos when their top rank is low/moderate
          const scoreA = comboA.compareValue - (a.cards.length - 1) * 3 + clearPenaltyA;
          const scoreB = comboB.compareValue - (b.cards.length - 1) * 3 + clearPenaltyB;
          if (scoreA !== scoreB) return scoreA - scoreB;
        }
        if (comboA.compareValue !== comboB.compareValue) {
          return comboA.compareValue - comboB.compareValue;
        }
        return b.cards.length - a.cards.length;
      });
      return sorted[0]!.intent;
    }
  } else {
    // Following an active trick
    const sameTier = validPlays.filter(
      (p) => (p.combo?.overrideTier ?? 0) === currentCombo.overrideTier
    );
    if (sameTier.length > 0) {
      const rankCounts = new Map<string, number>();
      for (const card of hand) {
        rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
      }

      // Check top-of-pile burn_on_four_of_rank run length for President-style games
      let pileTopRank: string | null = null;
      let pileTopRun = 0;
      if (state.playPile.length > 0) {
        const topCard = state.playPile[state.playPile.length - 1]!;
        if (cardHasEffect(topCard, "burn_on_four_of_rank")) {
          pileTopRank = topCard.rank;
          for (let i = state.playPile.length - 1; i >= 0; i--) {
            if (state.playPile[i]!.rank === pileTopRank) pileTopRun += 1;
            else break;
          }
        }
      }

      // Identify ranks that participate in a potential straight so standard bots avoid breaking straights
      const straightProtectedRanks = new Set<string>();
      if (difficulty === "standard" && playRules.straightRules) {
        const seq = playRules.straightRules.sequenceOrder;
        const minLen = Math.max(3, playRules.straightRules.minLength);
        const handRanks = new Set(hand.map((c) => c.rank));
        for (let start = 0; start <= seq.length - minLen; start++) {
          let ok = true;
          for (let off = 0; off < minLen; off++) {
            if (!handRanks.has(seq[start + off]!)) {
              ok = false;
              break;
            }
          }
          if (ok) {
            for (let off = 0; off < minLen; off++) {
              straightProtectedRanks.add(seq[start + off]!);
            }
          }
        }
      }

      const breakPenalty = (play: CandidatePlay): number => {
        if (difficulty !== "standard") return 0;
        let penalty = 0;
        const isSingle = play.combo?.kind === "single";
        const firstCard = play.cards[0]!;
        if (isSingle) {
          const count = rankCounts.get(firstCard.rank) ?? 1;
          if (count >= 4) penalty += 20;
          else if (count === 3) penalty += 8;
          else if (count === 2) penalty += 4;
          if (straightProtectedRanks.has(firstCard.rank)) penalty += 6;
        }
        // Hold clear_pile cards (like 2s) against low leads unless finishing soon
        const hasClear = play.cards.some((c) => cardHasEffect(c, "clear_pile"));
        if (
          hasClear &&
          currentCombo.compareValue < 13 &&
          hand.length > 3 &&
          minOpponentHand > 2
        ) {
          penalty += 14;
        }
        // Big bonus for completing a 4-of-a-rank pile burn
        if (
          pileTopRank !== null &&
          play.cards.every((c) => c.rank === pileTopRank) &&
          pileTopRun + play.cards.length >= 4
        ) {
          penalty -= 25;
        }
        return penalty;
      };

      const sorted = [...sameTier].sort((a, b) => {
        const comboA = a.combo!;
        const comboB = b.combo!;
        if (comboA.length !== comboB.length) {
          return comboA.length - comboB.length;
        }
        const scoreA = comboA.compareValue + breakPenalty(a);
        const scoreB = comboB.compareValue + breakPenalty(b);
        if (scoreA !== scoreB) return scoreA - scoreB;
        return comboA.compareValue - comboB.compareValue;
      });

      const best = sorted[0]!;
      // In President-style games, consider passing rather than wasting a 2 on a tiny lead
      if (
        difficulty === "standard" &&
        canPass &&
        best.cards.some((c) => cardHasEffect(c, "clear_pile")) &&
        currentCombo.compareValue <= 10 &&
        hand.length > 4 &&
        minOpponentHand > 2
      ) {
        return passIntent;
      }
      return best.intent;
    }

    const bombs = validPlays.filter(
      (p) => (p.combo?.overrideTier ?? 0) > currentCombo.overrideTier
    );
    const shouldBomb =
      bombs.length > 0 &&
      (!canPass ||
        (difficulty === "standard"
          ? hand.length <= 6 ||
            minOpponentHand <= 4 ||
            currentCombo.compareValue >= 14
          : hand.length <= 4 || minOpponentHand <= 4));

    if (shouldBomb) {
      const sortedBombs = [...bombs].sort((a, b) => {
        const comboA = a.combo!;
        const comboB = b.combo!;
        if (comboA.overrideTier !== comboB.overrideTier) {
          return comboA.overrideTier - comboB.overrideTier;
        }
        if (comboA.length !== comboB.length) {
          return comboA.length - comboB.length;
        }
        return comboA.compareValue - comboB.compareValue;
      });
      return sortedBombs[0]!.intent;
    }
  }

  if (canPass) {
    return passIntent;
  }
  if (canDraw) {
    return drawIntent;
  }
  return validPlays[0]?.intent ?? null;
}

function chooseMatchTopIntent(
  state: MatchState,
  botPlayerId: string,
  hand: readonly CardInstance[],
  difficulty: BotDifficulty
): PlayerIntent | null {
  const playRules = state.definition.playRules;
  if (playRules.mode !== "match_top") return null;

  const candidates: CardInstance[][] = [];
  for (const card of hand) {
    candidates.push([card]);
  }

  if (playRules.allowMultiSameRank) {
    const byRank = new Map<string, CardInstance[]>();
    for (const card of hand) {
      const list = byRank.get(card.rank) ?? [];
      list.push(card);
      byRank.set(card.rank, list);
    }
    for (const group of byRank.values()) {
      if (group.length >= 2) {
        const topCard =
          state.playPile.length > 0
            ? state.playPile[state.playPile.length - 1]!
            : null;
        const effectiveSuit = state.activeSuit ?? topCard?.suit ?? null;
        const effectiveColor = state.activeColor ?? topCard?.color ?? null;
        const isDirectLead = (c: CardInstance): boolean => {
          if (!topCard) return true;
          if (c.effects.some((e) => e.type === "wild")) return true;
          return playRules.matchBy.some((m) =>
            m === "suit"
              ? effectiveSuit !== null && c.suit === effectiveSuit
              : m === "color"
                ? effectiveColor !== null && c.color === effectiveColor
                : c.rank === topCard.rank
          );
        };
        const ordered = [...group].sort(
          (a, b) => Number(isDirectLead(b)) - Number(isDirectLead(a))
        );
        candidates.push(ordered);
      }
    }
  }

  const validPlays: CandidatePlay[] = [];
  for (const cards of candidates) {
    const intent = buildPlayIntent(botPlayerId, cards, hand, state.definition);
    if (validateIntent(state, intent).valid) {
      validPlays.push({ cards, intent, combo: null });
    }
  }

  if (validPlays.length > 0) {
    const winningPlay = validPlays.find((p) => p.cards.length === hand.length);
    if (winningPlay) {
      return winningPlay.intent;
    }

    const nonWildPlays = validPlays.filter(
      (p) => !p.cards.some((c) => cardHasEffect(c, "wild"))
    );
    const pool = nonWildPlays.length > 0 ? nonWildPlays : validPlays;
    const minOpponentHand = getMinOpponentHandCount(state, botPlayerId);
    const nextPlayerId = getNextActivePlayerId(state, botPlayerId);
    const nextIsTeammate = isTeammate(state, botPlayerId, nextPlayerId);
    const penaltyScoring =
      state.definition.roundRules.scoring.mode === "hand_penalty_sum";

    const colorCounts = new Map<string, number>();
    for (const c of hand) {
      if (c.color) {
        colorCounts.set(c.color, (colorCounts.get(c.color) ?? 0) + 1);
      }
    }

    const scorePlay = (play: CandidatePlay): number => {
      let score = play.cards.length * 10;
      const lead = play.cards[0]!;
      const hasForceDraw = play.cards.some((c) =>
        cardHasEffect(c, "force_draw")
      );
      const hasDisrupt =
        hasForceDraw ||
        play.cards.some(
          (c) =>
            cardHasEffect(c, "skip_next") ||
            cardHasEffect(c, "reverse_direction") ||
            cardHasEffect(c, "clear_pile")
        );

      if (difficulty === "standard") {
        if (state.pendingDrawPenalty > 0 && hasForceDraw) {
          score += 50;
        }
        if (state.pendingDrawPenalty === 0 && nextIsTeammate) {
          if (
            hasForceDraw ||
            play.cards.some((c) => cardHasEffect(c, "skip_next"))
          ) {
            score -= 40;
          }
        }
        if (minOpponentHand <= 3 && hasDisrupt && !nextIsTeammate) {
          score += 35;
        }
        if (lead.color) {
          score += (colorCounts.get(lead.color) ?? 0) * 2;
        }
        if (penaltyScoring) {
          score += lead.rankValue;
        }
      } else {
        score += lead.rankValue * 0.1;
      }

      return score;
    };

    const sorted = [...pool].sort((a, b) => scorePlay(b) - scorePlay(a));
    return sorted[0]!.intent;
  }

  const drawIntent: PlayerIntent = { type: "draw_card", playerId: botPlayerId };
  if (validateIntent(state, drawIntent).valid) {
    return drawIntent;
  }

  const passIntent: PlayerIntent = { type: "pass", playerId: botPlayerId };
  if (validateIntent(state, passIntent).valid) {
    return passIntent;
  }

  return null;
}

function chooseBlackjackBotIntent(
  state: MatchState,
  botPlayerId: string,
  difficulty: BotDifficulty
): PlayerIntent | null {
  const casino = state.casino;
  const bj = casino?.blackjack;
  if (!casino || !bj || state.definition.playRules.mode !== "blackjack_table") {
    return null;
  }
  const rules = state.definition.playRules;
  const seat = casino.seats.find((s) => s.playerId === botPlayerId);
  if (!seat || seat.isEliminated) return null;

  if (state.phase === "betting") {
    if (seat.currentBet > 0) return null;
    const maxBet = Math.min(rules.maxBet, seat.chips);
    if (maxBet < rules.minBet) return null;
    const multiplier =
      difficulty === "standard"
        ? seat.chips >= rules.minBet * 15
          ? 2
          : 1
        : 1 + ((state.roundNumber + seat.chips) % 3);
    const desired = Math.min(maxBet, Math.max(rules.minBet, rules.minBet * multiplier));
    const intent: PlayerIntent = {
      type: "place_bet",
      playerId: botPlayerId,
      amount: desired
    };
    if (validateIntent(state, intent).valid) return intent;
    const fallback: PlayerIntent = {
      type: "place_bet",
      playerId: botPlayerId,
      amount: rules.minBet
    };
    return validateIntent(state, fallback).valid ? fallback : null;
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.playerId !== botPlayerId) {
    return null;
  }
  const hands = bj.seatHands[botPlayerId] ?? [];
  const activeIdx = bj.activeHandIndexByPlayer[botPlayerId] ?? 0;
  const hand = hands[activeIdx];
  if (!hand || hand.status !== "playing") return null;

  const upcard = bj.dealerHand[0];
  const dealerUp = upcard ? getBlackjackCardPoints(upcard) : 10;
  const { total, isSoft } = hand.value;

  const tryAction = (
    action: "hit" | "stand" | "double_down" | "split"
  ): PlayerIntent | null => {
    const candidate: PlayerIntent = {
      type: "blackjack_action",
      playerId: botPlayerId,
      action
    };
    return validateIntent(state, candidate).valid ? candidate : null;
  };

  if (difficulty === "standard") {
    // Split Aces or 8s
    if (hand.cards.length === 2) {
      const r0 = hand.cards[0]!.rank.toUpperCase();
      const r1 = hand.cards[1]!.rank.toUpperCase();
      if ((r0 === "A" && r1 === "A") || (r0 === "8" && r1 === "8")) {
        const split = tryAction("split");
        if (split) return split;
      }
      if (total === 11 && dealerUp <= 10) {
        const dbl = tryAction("double_down");
        if (dbl) return dbl;
      }
      if (total === 10 && dealerUp <= 9) {
        const dbl = tryAction("double_down");
        if (dbl) return dbl;
      }
      if (total === 9 && dealerUp >= 3 && dealerUp <= 6) {
        const dbl = tryAction("double_down");
        if (dbl) return dbl;
      }
    }

    if (isSoft) {
      if (total >= 19) return tryAction("stand");
      if (total === 18 && dealerUp <= 8) return tryAction("stand");
      return tryAction("hit");
    }

    if (total >= 17) return tryAction("stand");
    if (total >= 13 && dealerUp <= 6) return tryAction("stand");
    if (total === 12 && dealerUp >= 4 && dealerUp <= 6) return tryAction("stand");
    return tryAction("hit");
  }

  // Casual policy
  if (total === 11 && hand.cards.length === 2 && state.roundNumber % 2 === 0) {
    const dbl = tryAction("double_down");
    if (dbl) return dbl;
  }
  if (total >= 16) return tryAction("stand");
  return tryAction("hit");
}

function deterministicUnitRoll(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}

function getPokerBotProfile(botPlayerId: string): {
  aggression: number;
  bluffRate: number;
  looseness: number;
} {
  const bucket = Math.floor(deterministicUnitRoll(`profile:${botPlayerId}`) * 3);
  if (bucket === 0) {
    // Tight-aggressive
    return { aggression: 0.04, bluffRate: 0.08, looseness: -0.04 };
  }
  if (bucket === 2) {
    // Bold / loose-aggressive
    return { aggression: -0.04, bluffRate: 0.18, looseness: 0.05 };
  }
  // Balanced
  return { aggression: 0, bluffRate: 0.13, looseness: 0 };
}

function computeDrawEquityBonus(cards: readonly CardInstance[]): number {
  if (cards.length < 5 || cards.length >= 7) return 0;
  let bonus = 0;

  // Flush draw (4 of the same suit)
  const suitCounts = new Map<string, number>();
  for (const c of cards) {
    if (c.suit) {
      suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
    }
  }
  for (const count of suitCounts.values()) {
    if (count === 4) {
      bonus += 0.12;
      break;
    }
  }

  // Open-ended straight draw (4 distinct consecutive ranks)
  const rankSet = new Set<number>();
  for (const c of cards) {
    const rv = getPokerRankValue(c);
    rankSet.add(rv);
    if (rv === 14) rankSet.add(1);
  }
  const sortedRanks = Array.from(rankSet).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i] === sortedRanks[i - 1]! + 1) {
      run += 1;
      if (run >= 4) {
        bonus += 0.09;
        break;
      }
    } else {
      run = 1;
    }
  }

  return Math.min(0.18, bonus);
}

function estimatePokerStrength(
  holeCards: readonly CardInstance[],
  communityCards: readonly CardInstance[]
): number {
  if (holeCards.length < 2) return 0.3;
  const all = [...holeCards, ...communityCards];
  if (all.length >= 5) {
    const ev = evaluateBestPokerHand(all);
    const topRank = ev.tiebreakers[0] ?? 2;
    const rankBonus = (topRank - 2) / 12; // 0..1
    const drawBonus = computeDrawEquityBonus(all);
    let base = 0.14;
    switch (ev.category) {
      case 0:
        base = 0.14 + rankBonus * 0.14;
        break;
      case 1:
        base = 0.42 + rankBonus * 0.2;
        break;
      case 2:
        base = 0.68 + rankBonus * 0.09;
        break;
      case 3:
        base = 0.78 + rankBonus * 0.07;
        break;
      case 4:
        base = 0.86 + rankBonus * 0.05;
        break;
      case 5:
        base = 0.91 + rankBonus * 0.04;
        break;
      case 6:
        base = 0.95 + rankBonus * 0.02;
        break;
      default:
        return Math.min(1, 0.98 + ev.category * 0.002);
    }
    return Math.min(0.99, base + drawBonus);
  }

  // Pre-flop heuristic across all hole-card pairs (supports 2+ hole-card variants)
  let best = 0.08;
  for (let i = 0; i < holeCards.length; i++) {
    for (let j = i + 1; j < holeCards.length; j++) {
      const a = holeCards[i]!;
      const b = holeCards[j]!;
      const r0 = getPokerRankValue(a);
      const r1 = getPokerRankValue(b);
      const hi = Math.max(r0, r1);
      const lo = Math.min(r0, r1);
      const isPair = r0 === r1;
      const isSuited = a.suit !== null && a.suit === b.suit;
      const gap = hi - lo;

      let score = isPair
        ? 0.56 + (hi / 14) * 0.4
        : ((hi + lo) / 28) * 0.58 +
          (isSuited ? 0.08 : 0) +
          (gap <= 2 ? 0.06 : 0) +
          (hi === 14 && lo >= 10 ? 0.14 : 0);
      if (score > best) best = score;
    }
  }
  return Math.min(0.95, Math.max(0.08, best));
}

function choosePokerBotIntent(
  state: MatchState,
  botPlayerId: string,
  difficulty: BotDifficulty
): PlayerIntent | null {
  const casino = state.casino;
  const poker = casino?.poker;
  if (!casino || !poker || state.definition.playRules.mode !== "betting_showdown") {
    return null;
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.playerId !== botPlayerId) return null;
  const seat = casino.seats.find((s) => s.playerId === botPlayerId);
  if (!seat || seat.isEliminated) return null;

  const rules = state.definition.playRules;
  const activeBigBlind = poker.currentBigBlind || rules.bigBlind;
  const toCall = Math.max(0, poker.currentBetToMatch - seat.currentBet);
  const potOdds = toCall > 0 ? toCall / (poker.potTotal + toCall) : 0;
  const strength = estimatePokerStrength(activePlayer.hand, poker.communityCards);
  const minRaiseTarget =
    poker.currentBetToMatch + Math.max(activeBigBlind, poker.minRaiseDelta);
  const maxTotalBet = seat.currentBet + seat.chips;
  const profile = getPokerBotProfile(botPlayerId);
  const roll = deterministicUnitRoll(
    `${state.matchId}:${state.roundNumber}:${state.turnNumber}:${poker.streetIndex}:${botPlayerId}`
  );
  const sizingFactor = 0.45 + roll * 0.3; // 0.45x .. 0.75x pot

  const tryPoker = (
    action: "fold" | "check" | "call" | "bet" | "raise" | "all_in",
    amount?: number
  ): PlayerIntent | null => {
    const candidate: PlayerIntent =
      amount !== undefined
        ? { type: "poker_action", playerId: botPlayerId, action, amount }
        : { type: "poker_action", playerId: botPlayerId, action };
    return validateIntent(state, candidate).valid ? candidate : null;
  };

  if (difficulty === "standard") {
    const betThreshold = 0.46 + profile.aggression;
    const isPostFlop = poker.communityCards.length >= 3;
    const isAggressorOrOpening =
      poker.lastAggressorPlayerId === botPlayerId ||
      poker.lastAggressorPlayerId === null;
    const shouldBluffBet =
      isPostFlop &&
      poker.communityCards.length <= 4 &&
      isAggressorOrOpening &&
      roll < profile.bluffRate;

    if (toCall === 0) {
      // Value bet strong One Pair+, or pot-aware c-bet/bluff when checked to
      if (strength >= betThreshold || shouldBluffBet) {
        if (poker.currentBetToMatch > 0) {
          if (maxTotalBet >= minRaiseTarget && strength >= 0.62 + profile.aggression) {
            const potRaise = Math.round(poker.potTotal * sizingFactor);
            const target = Math.min(
              maxTotalBet,
              Math.max(minRaiseTarget, poker.currentBetToMatch + Math.max(activeBigBlind * 2, potRaise))
            );
            const raise = tryPoker("raise", target);
            if (raise) return raise;
          }
        } else {
          const rawSize =
            poker.potTotal > 0
              ? Math.round(poker.potTotal * sizingFactor)
              : activeBigBlind * 2;
          const size = Math.min(maxTotalBet, Math.max(activeBigBlind, rawSize));
          const bet = tryPoker("bet", size);
          if (bet) return bet;
        }
      }
      return tryPoker("check");
    }

    // Facing a bet/raise: raise strong hands or occasional semi-bluff on draw
    const raiseThreshold = 0.72 + profile.aggression;
    if (
      maxTotalBet >= minRaiseTarget &&
      (strength >= raiseThreshold || (roll < profile.bluffRate * 0.45 && strength >= 0.34))
    ) {
      const potRaise = Math.round((poker.potTotal + toCall) * sizingFactor);
      const target = Math.min(
        maxTotalBet,
        Math.max(minRaiseTarget, poker.currentBetToMatch + Math.max(activeBigBlind * 2, potRaise))
      );
      const raise = tryPoker("raise", target);
      if (raise) return raise;
    }

    const callThreshold = Math.max(0.24, potOdds + 0.05 - profile.looseness);
    if (strength >= callThreshold || (toCall <= activeBigBlind && strength >= 0.22)) {
      return tryPoker("call") ?? tryPoker("all_in");
    }

    return tryPoker("fold") ?? tryPoker("check");
  }

  // Casual policy: looser, calls more often
  if (toCall === 0) {
    if (strength >= 0.80) {
      if (poker.currentBetToMatch > 0) {
        if (maxTotalBet >= minRaiseTarget) {
          const raise = tryPoker("raise", Math.min(maxTotalBet, minRaiseTarget));
          if (raise) return raise;
        }
      } else {
        const bet = tryPoker("bet", Math.min(maxTotalBet, activeBigBlind));
        if (bet) return bet;
      }
    }
    return tryPoker("check");
  }
  if (strength >= 0.28 || toCall <= activeBigBlind * 2) {
    return tryPoker("call") ?? tryPoker("all_in");
  }
  return tryPoker("fold") ?? tryPoker("call");
}

export function chooseBotIntent(
  state: MatchState,
  botPlayerId: string,
  options: ChooseBotIntentOptions = {}
): PlayerIntent | null {
  if (state.phase === "finished") {
    return null;
  }

  const botPlayer = state.players.find((p) => p.playerId === botPlayerId);
  if (!botPlayer) {
    return null;
  }

  const difficulty: BotDifficulty = options.difficulty ?? "standard";

  if (state.phase === "buy_in" && state.definition.playRules.mode === "betting_showdown") {
    const seat = state.casino?.seats.find((s) => s.playerId === botPlayerId);
    if (seat && !seat.hasConfirmedBuyIn) {
      const bounds = computePokerBuyInBounds(state, botPlayerId);
      const defaultAmount = Math.min(
        bounds.max,
        Math.max(bounds.min, state.definition.playRules.startingChips)
      );
      const intent: PlayerIntent = {
        type: "buy_in",
        playerId: botPlayerId,
        amount: defaultAmount
      };
      return validateIntent(state, intent).valid ? intent : null;
    }
    return null;
  }

  if (state.phase === "hand_settlement") {
    const seat = state.casino?.seats.find((s) => s.playerId === botPlayerId);
    if (!seat || seat.hasCashedOut) return null;

    if (
      state.definition.playRules.mode === "betting_showdown" &&
      seat.chips <= 0
    ) {
      const bounds = computePokerBuyInBounds(state, botPlayerId);
      if (bounds.canRebuy) {
        const rebuyAmount = Math.min(
          bounds.max,
          Math.max(bounds.min, state.definition.playRules.startingChips)
        );
        const rebuyIntent: PlayerIntent = {
          type: "rebuy",
          playerId: botPlayerId,
          amount: rebuyAmount
        };
        if (validateIntent(state, rebuyIntent).valid) {
          return rebuyIntent;
        }
      }
      return null;
    }

    if (
      state.definition.playRules.mode === "blackjack_table" &&
      seat.chips < state.definition.playRules.minBet &&
      state.definition.playRules.rebuy.enabled
    ) {
      const rebuyIntent: PlayerIntent = {
        type: "rebuy",
        playerId: botPlayerId,
        amount: state.definition.playRules.startingChips
      };
      if (validateIntent(state, rebuyIntent).valid) {
        return rebuyIntent;
      }
      return null;
    }

    if (!seat.isEliminated && !seat.hasConfirmedNextHand) {
      const intent: PlayerIntent = { type: "next_hand", playerId: botPlayerId };
      return validateIntent(state, intent).valid ? intent : null;
    }
    return null;
  }

  if (state.definition.playRules.mode === "blackjack_table") {
    return chooseBlackjackBotIntent(state, botPlayerId, difficulty);
  }

  if (state.definition.playRules.mode === "betting_showdown") {
    return choosePokerBotIntent(state, botPlayerId, difficulty);
  }

  if (state.phase === "deck_cut") {
    if (!state.deckCut || state.deckCut.cutterPlayerId !== botPlayerId) {
      return null;
    }
    const deckSize = Math.max(2, state.deckCut.deckSize);
    const pct = 0.35 + ((state.roundNumber * 17 + botPlayer.seatIndex * 11) % 30) / 100;
    const cutIndex = Math.max(1, Math.min(deckSize - 1, Math.floor(deckSize * pct)));
    const intent: PlayerIntent = {
      type: "cut_deck",
      playerId: botPlayerId,
      cutIndex
    };
    return validateIntent(state, intent).valid ? intent : null;
  }

  if (state.phase === "hand_arrange") {
    if (
      state.handArrange &&
      !state.handArrange.readyPlayerIds.includes(botPlayerId)
    ) {
      const intent: PlayerIntent = {
        type: "ready_hand",
        playerId: botPlayerId
      };
      return validateIntent(state, intent).valid ? intent : null;
    }
    return null;
  }

  if (state.phase === "round_summary") {
    if (
      state.roundSummary &&
      !state.roundSummary.readyPlayerIds.includes(botPlayerId)
    ) {
      const intent: PlayerIntent = {
        type: "continue_round",
        playerId: botPlayerId
      };
      return validateIntent(state, intent).valid ? intent : null;
    }
    return null;
  }

  if (state.phase === "card_exchange") {
    return chooseExchangeIntent(state, botPlayerId, botPlayer.hand, difficulty);
  }

  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.playerId !== botPlayerId) {
    return null;
  }

  if (state.definition.playRules.mode === "climb_combo") {
    return chooseClimbComboIntent(
      state,
      botPlayerId,
      botPlayer.hand,
      state.definition.playRules,
      difficulty
    );
  }

  return chooseMatchTopIntent(state, botPlayerId, botPlayer.hand, difficulty);
}
