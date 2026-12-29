import {
  orderComboCards,
  type CardInstance,
  type EngineEvent,
  type EvaluatedCombo,
  type GameDefinition,
  type PlayerViewState,
  type PublicPlayerView
} from "@talo/engine";

export type HandSortMode = "rank_asc" | "rank_desc" | "suit" | "custom";

const SUIT_ORDER: Record<string, number> = {
  spades: 0,
  clubs: 1,
  diamonds: 2,
  hearts: 3
};

const COLOR_ORDER: Record<string, number> = {
  red: 0,
  blue: 1,
  green: 2,
  gold: 3,
  orange: 4,
  purple: 5,
  teal: 6,
  pink: 7,
  black: 8
};

export function isColorOnlyHand(
  cards: readonly CardInstance[],
  definition?: GameDefinition | null
): boolean {
  if (definition && definition.deck.cards.length > 0) {
    const anySuit = definition.deck.cards.some((c) => c.suit !== null);
    const anyColor = definition.deck.cards.some((c) => c.color !== null);
    return !anySuit && anyColor;
  }
  if (cards.length === 0) return false;
  const anySuit = cards.some((c) => c.suit !== null);
  const anyColor = cards.some((c) => c.color !== null);
  return !anySuit && anyColor;
}

function colorSortWeight(color: string | null): number {
  if (color === null) return 999;
  const normalized = color.toLowerCase();
  const known = COLOR_ORDER[normalized];
  if (known !== undefined) return known;
  return 100 + normalized.charCodeAt(0);
}

function suitSortWeight(suit: string | null, color: string | null): number {
  if (suit !== null && SUIT_ORDER[suit] !== undefined) {
    return SUIT_ORDER[suit]!;
  }
  if (suit !== null) {
    return 10 + suit.charCodeAt(0);
  }
  if (color !== null) {
    return 50 + colorSortWeight(color);
  }
  return 999;
}

export function sortHand(
  cards: readonly CardInstance[],
  mode: HandSortMode,
  colorOnly = false,
  customOrder?: readonly string[]
): CardInstance[] {
  if (mode === "custom" && customOrder && customOrder.length > 0) {
    const pos = new Map(customOrder.map((id, idx) => [id, idx]));
    return [...cards].sort((a, b) => {
      const pa = pos.get(a.instanceId);
      const pb = pos.get(b.instanceId);
      if (pa !== undefined && pb !== undefined) return pa - pb;
      if (pa !== undefined) return -1;
      if (pb !== undefined) return 1;
      if (a.rankValue !== b.rankValue) return a.rankValue - b.rankValue;
      return a.instanceId.localeCompare(b.instanceId);
    });
  }

  return [...cards].sort((a, b) => {
    if (mode === "suit") {
      if (colorOnly) {
        const cw = colorSortWeight(a.color) - colorSortWeight(b.color);
        if (cw !== 0) return cw;
        const cName = (a.color ?? "").localeCompare(b.color ?? "");
        if (cName !== 0) return cName;
        if (a.rankValue !== b.rankValue) return a.rankValue - b.rankValue;
        return a.instanceId.localeCompare(b.instanceId);
      }

      const sw =
        suitSortWeight(a.suit, a.color) - suitSortWeight(b.suit, b.color);
      if (sw !== 0) return sw;
      if (a.rankValue !== b.rankValue) return a.rankValue - b.rankValue;
      return a.instanceId.localeCompare(b.instanceId);
    }

    const rankDiff =
      mode === "rank_asc" || mode === "custom"
        ? a.rankValue - b.rankValue
        : b.rankValue - a.rankValue;
    if (rankDiff !== 0) return rankDiff;

    const sw =
      suitSortWeight(a.suit, a.color) - suitSortWeight(b.suit, b.color);
    if (sw !== 0) return sw;

    return a.instanceId.localeCompare(b.instanceId);
  });
}

export function formatCompactCard(card: CardInstance): string {
  if (card.suit) {
    return `${card.rank}${formatSuitSymbol(card.suit)}`;
  }
  if (card.rank === "BJ" || card.rank === "RJ") {
    return card.rank;
  }
  if (card.color) {
    return `${card.color.charAt(0).toUpperCase()}${card.rank}`;
  }
  return card.rank;
}

export function orderPlayCardsForDisplay(
  cards: readonly CardInstance[],
  combo: EvaluatedCombo | null,
  definition?: GameDefinition | null
): CardInstance[] {
  if (definition?.playRules.mode === "climb_combo") {
    return orderComboCards(cards, combo, definition.playRules);
  }
  return [...cards];
}

export function getHighestRankCardIds(
  hand: readonly CardInstance[],
  count: number
): string[] {
  if (count <= 0) return [];
  return [...hand]
    .sort((a, b) => {
      if (b.rankValue !== a.rankValue) return b.rankValue - a.rankValue;
      return a.instanceId.localeCompare(b.instanceId);
    })
    .slice(0, count)
    .map((c) => c.instanceId);
}

export function orderOpponentsRelativeToViewer(
  players: readonly PublicPlayerView[],
  viewerPlayerId: string
): PublicPlayerView[] {
  const sortedBySeat = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const viewerIdx = sortedBySeat.findIndex(
    (p) => p.playerId === viewerPlayerId
  );
  if (viewerIdx === -1) {
    return sortedBySeat;
  }

  const rotated: PublicPlayerView[] = [];
  for (let offset = 1; offset < sortedBySeat.length; offset++) {
    const idx = (viewerIdx + offset) % sortedBySeat.length;
    const player = sortedBySeat[idx];
    if (player) {
      rotated.push(player);
    }
  }
  return rotated;
}

export function getWildDeclarationTarget(
  selectedCards: readonly CardInstance[],
  definition?: GameDefinition | null
): "color" | "suit" | null {
  if (selectedCards.length === 0) return null;

  for (const card of selectedCards) {
    const chooseEffect = card.effects.find((e) => e.type === "choose_suit");
    if (chooseEffect?.type === "choose_suit") {
      return chooseEffect.target;
    }
  }

  const hasWild = selectedCards.some((card) =>
    card.effects.some((e) => e.type === "wild")
  );
  if (
    hasWild &&
    definition?.playRules.mode === "match_top" &&
    definition.playRules.mustDeclareOnWild !== "none"
  ) {
    return definition.playRules.mustDeclareOnWild;
  }

  return null;
}

export function getDeclarationChoices(
  target: "color" | "suit",
  definition?: GameDefinition | null
): string[] {
  const found = new Set<string>();
  if (definition) {
    for (const card of definition.deck.cards) {
      const value = target === "color" ? card.color : card.suit;
      if (value) {
        found.add(value);
      }
    }
  }

  if (found.size > 0) {
    return Array.from(found);
  }

  return target === "color"
    ? ["red", "blue", "green", "gold"]
    : ["spades", "hearts", "diamonds", "clubs"];
}

export function isDrawPileActive(
  state: PlayerViewState,
  definition?: GameDefinition | null
): boolean {
  if (definition) {
    return (
      definition.zones.drawPile.enabled ||
      definition.playRules.mode === "match_top"
    );
  }
  return (
    state.drawPileCount > 0 ||
    state.pendingDrawPenalty > 0 ||
    state.hasDrawnThisTurn
  );
}

export function isBombCombo(combo: EvaluatedCombo | null): boolean {
  return combo !== null && combo.overrideTier > 0;
}

export function formatComboLabel(combo: EvaluatedCombo | null): string {
  if (!combo) return "Play";
  switch (combo.kind) {
    case "single":
      return combo.rank ? `Single · ${combo.rank}` : "Single";
    case "pair":
      return combo.rank ? `Pair · ${combo.rank}s` : "Pair";
    case "triple":
      return combo.rank ? `Triple · ${combo.rank}s` : "Triple";
    case "four_of_a_kind":
      return combo.rank
        ? `Four of a Kind · ${combo.rank}s`
        : "Four of a Kind";
    case "flanked_triple":
      return combo.rank
        ? `Triple Bridge · ${combo.rank}s`
        : "Triple Bridge";
    case "straight":
      return `Straight · ${combo.length} cards`;
    case "straight_flush":
      return `Straight Flush · ${combo.length} cards`;
  }
}

export function formatSuitSymbol(suit: string | null): string {
  switch (suit) {
    case "spades":
      return "♠";
    case "hearts":
      return "♥";
    case "diamonds":
      return "♦";
    case "clubs":
      return "♣";
    default:
      return suit ?? "";
  }
}

export function formatCardTemplateHint(templateId: string): string {
  if (templateId === "3_spades") return "3♠";
  const parts = templateId.split("_");
  if (parts.length === 2 && parts[0] && parts[1]) {
    const sym = formatSuitSymbol(parts[1]);
    if (sym !== parts[1]) {
      return `${parts[0]}${sym}`;
    }
  }
  return templateId;
}

export function getOpeningRequiredCardId(
  state: PlayerViewState,
  definition?: GameDefinition | null
): string | null {
  if (!definition) return null;
  if (state.roundNumber !== 1 || state.roundTurnNumber !== 0) return null;
  const rule = definition.turnOrder.firstRoundLeader;
  if (rule.mode === "card_holder" && rule.mustIncludeCard) {
    return rule.cardTemplateId;
  }
  return null;
}

export type ActivityLogTone = "play" | "bomb" | "bet" | "settlement" | "system";

export interface ActivityLogEntry {
  text: string;
  tone: ActivityLogTone;
}

function formatEffectLabel(effectType: string): string {
  switch (effectType) {
    case "skip_next":
      return "Skip";
    case "reverse_direction":
      return "Reverse";
    case "force_draw":
      return "Forced Draw";
    case "choose_suit":
      return "Color/Suit Pick";
    case "wild":
      return "Wild";
    case "clear_pile":
      return "Clear Pile";
    case "burn_on_four_of_rank":
      return "Four-of-a-Kind Burn";
    default:
      return effectType;
  }
}

export function formatActivityLogEntry(
  event: EngineEvent,
  players: readonly PublicPlayerView[]
): ActivityLogEntry | null {
  const nameOf = (playerId: string | null) =>
    (playerId
      ? players.find((p) => p.playerId === playerId)?.displayName
      : undefined) ?? "Player";

  switch (event.type) {
    case "match_started":
      return {
        text: `Match started (${event.playerIds.length} players)`,
        tone: "system"
      };
    case "deck_cut_started":
      return {
        text: `${nameOf(event.cutterPlayerId)} is cutting the deck for Round ${event.roundNumber}`,
        tone: "system"
      };
    case "deck_cut":
      return {
        text: `${nameOf(event.cutterPlayerId)} cut the deck at card ${event.cutIndex}/${event.deckSize}`,
        tone: "system"
      };
    case "hand_arrange_started":
      return {
        text: `Round ${event.roundNumber} · Arrange your hand (${event.durationSeconds}s)`,
        tone: "system"
      };
    case "exchange_exempted":
      return {
        text: `${event.label}! ${nameOf(event.lowPlayerId)} keeps both Jokers — ${nameOf(event.leaderPlayerId ?? event.highPlayerId)} leads`,
        tone: "bomb"
      };
    case "round_summary_started":
      return {
        text: `Round ${event.roundNumber} standings`,
        tone: "settlement"
      };
    case "round_started":
      return {
        text: `Round ${event.roundNumber} started · ${nameOf(event.leaderPlayerId)} leads`,
        tone: "system"
      };
    case "cards_played": {
      const cardNames = event.cards.map(formatCompactCard).join(" ");
      const comboText = event.combo ? ` (${formatComboLabel(event.combo)})` : "";
      const decl = event.declaredColor
        ? ` → ${event.declaredColor}`
        : event.declaredSuit
          ? ` → ${formatSuitSymbol(event.declaredSuit)}`
          : "";
      const isBomb = isBombCombo(event.combo);
      return {
        text: `${nameOf(event.playerId)} played ${cardNames}${comboText}${decl}`,
        tone: isBomb ? "bomb" : "play"
      };
    }
    case "player_passed":
      return { text: `${nameOf(event.playerId)} passed`, tone: "system" };
    case "card_drawn":
      return {
        text: `${nameOf(event.playerId)} drew ${event.count} card${event.count === 1 ? "" : "s"}${event.fromPenalty ? " (penalty)" : ""}`,
        tone: "play"
      };
    case "trick_cleared":
      return {
        text: `Trick cleared · ${nameOf(event.nextLeaderPlayerId)} leads next`,
        tone: "system"
      };
    case "pile_reshuffled":
      return {
        text: `Reshuffled ${event.cardCount} discard cards into draw pile`,
        tone: "system"
      };
    case "effect_triggered":
      return {
        text: `${nameOf(event.playerId)} triggered ${formatEffectLabel(event.effectType)}`,
        tone: "bomb"
      };
    case "exchange_started":
      return {
        text: `Round ${event.roundNumber} King / Beggar exchange started`,
        tone: "system"
      };
    case "cards_exchanged": {
      const cardList =
        event.cards && event.cards.length > 0
          ? event.cards.map(formatCompactCard).join(" ")
          : null;
      const verb = event.step === "low_gives_highest" ? "gave" : "returned";
      return {
        text: cardList
          ? `${nameOf(event.fromPlayerId)} ${verb} ${cardList} to ${nameOf(event.toPlayerId)}`
          : `${nameOf(event.fromPlayerId)} exchanged ${event.count} card${event.count === 1 ? "" : "s"} with ${nameOf(event.toPlayerId)}`,
        tone: "play"
      };
    }
    case "player_finished_round":
      return {
        text: `${nameOf(event.playerId)} finished #${event.placement}!`,
        tone: "settlement"
      };
    case "round_ended":
      return {
        text: `Round ${event.roundNumber} complete`,
        tone: "settlement"
      };
    case "bet_placed":
      return {
        text: `${nameOf(event.playerId)} bet ${event.amount} chips`,
        tone: "bet"
      };
    case "blackjack_cards_dealt":
      return {
        text: `Hand ${event.handNumber} dealt`,
        tone: "system"
      };
    case "blackjack_action_taken": {
      const actionLabel =
        event.action === "double_down"
          ? "doubled down"
          : event.action === "split"
            ? "split hand"
            : event.action === "hit"
              ? "hit"
              : "stood";
      return {
        text: `${nameOf(event.playerId)} ${actionLabel}`,
        tone:
          event.action === "double_down" || event.action === "split"
            ? "bet"
            : "play"
      };
    }
    case "dealer_revealed":
      return {
        text: event.isBlackjack
          ? "Dealer revealed Blackjack (21)"
          : event.isBust
            ? `Dealer busted (${event.dealerTotal})`
            : `Dealer revealed ${event.dealerTotal}`,
        tone: "settlement"
      };
    case "poker_blinds_posted": {
      const parts: string[] = [];
      if (event.smallBlindPlayerId) {
        parts.push(
          `${nameOf(event.smallBlindPlayerId)} SB ${event.smallBlindAmount}`
        );
      }
      if (event.bigBlindPlayerId) {
        parts.push(
          `${nameOf(event.bigBlindPlayerId)} BB ${event.bigBlindAmount}`
        );
      }
      return {
        text: `Hand ${event.handNumber} blinds posted${parts.length > 0 ? ` · ${parts.join(", ")}` : ""}`,
        tone: "bet"
      };
    }
    case "poker_street_dealt":
      return {
        text: `${event.streetName} dealt${event.cards.length > 0 ? ` · ${event.cards.map((c) => `${c.rank}${formatSuitSymbol(c.suit)}`).join(" ")}` : ""}`,
        tone: "play"
      };
    case "poker_action_taken": {
      const verb =
        event.action === "fold"
          ? "folded"
          : event.action === "check"
            ? "checked"
            : event.action === "call"
              ? `called ${event.amount}`
              : event.action === "bet"
                ? `bet ${event.amount}`
                : event.action === "raise"
                  ? `raised to ${event.amount}`
                  : `went All-In (${event.amount})`;
      return {
        text: `${nameOf(event.playerId)} ${verb}`,
        tone:
          event.action === "fold" || event.action === "check"
            ? "system"
            : "bet"
      };
    }
    case "hand_settled":
      return {
        text: `Hand ${event.handNumber}: ${event.headline}`,
        tone: "settlement"
      };
    case "player_bought_in":
      return {
        text: `${nameOf(event.playerId)} bought in for ${event.amount} chips`,
        tone: "bet"
      };
    case "player_rebought":
      return {
        text: event.isTopUp
          ? `${nameOf(event.playerId)} topped up +${event.amount} chips`
          : `${nameOf(event.playerId)} rebought for ${event.amount} chips`,
        tone: "bet"
      };
    case "player_cashed_out":
      return {
        text: `${nameOf(event.playerId)} cashed out with ${event.chips} chips (${event.netProfit >= 0 ? "+" : ""}${event.netProfit})`,
        tone: "settlement"
      };
    case "blinds_escalated":
      return {
        text: `Blinds up! Level ${event.levelIndex + 1}: ${event.smallBlind}/${event.bigBlind}${event.ante > 0 ? ` (Ante ${event.ante})` : ""}`,
        tone: "system"
      };
    case "session_end_scheduled":
      return {
        text: `${nameOf(event.requestedByPlayerId)} scheduled session to end after this hand`,
        tone: "system"
      };
    case "match_ended": {
      const winner = event.matchResult.placements[0];
      return {
        text: winner
          ? `Match ended · ${winner.displayName} wins!`
          : "Match ended",
        tone: "settlement"
      };
    }
  }
}

export function formatEngineEventMessage(
  event: EngineEvent,
  players: readonly PublicPlayerView[]
): string | null {
  return formatActivityLogEntry(event, players)?.text ?? null;
}
