import type {
  CardInstance,
  EngineEvent,
  EvaluatedCombo,
  GameDefinition,
  PlayerViewState,
  PublicPlayerView
} from "@talo/engine";

export type HandSortMode = "rank_asc" | "rank_desc" | "suit";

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
  colorOnly = false
): CardInstance[] {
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
      mode === "rank_asc"
        ? a.rankValue - b.rankValue
        : b.rankValue - a.rankValue;
    if (rankDiff !== 0) return rankDiff;

    const sw =
      suitSortWeight(a.suit, a.color) - suitSortWeight(b.suit, b.color);
    if (sw !== 0) return sw;

    return a.instanceId.localeCompare(b.instanceId);
  });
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

export function formatEngineEventMessage(
  event: EngineEvent,
  players: readonly PublicPlayerView[]
): string | null {
  const nameOf = (playerId: string) =>
    players.find((p) => p.playerId === playerId)?.displayName ?? "Player";

  switch (event.type) {
    case "round_started":
      return `Round ${event.roundNumber} started · ${nameOf(event.leaderPlayerId)} leads`;
    case "cards_played": {
      const cardNames =
        event.cards.length <= 2
          ? event.cards.map((c) => c.name).join(", ")
          : `${event.cards.length} cards`;
      const comboText = event.combo ? ` (${formatComboLabel(event.combo)})` : "";
      const decl = event.declaredColor
        ? ` → ${event.declaredColor}`
        : event.declaredSuit
          ? ` → ${formatSuitSymbol(event.declaredSuit)}`
          : "";
      return `${nameOf(event.playerId)} played ${cardNames}${comboText}${decl}`;
    }
    case "player_passed":
      return `${nameOf(event.playerId)} passed`;
    case "card_drawn":
      return `${nameOf(event.playerId)} drew ${event.count} card${event.count === 1 ? "" : "s"}${event.fromPenalty ? " (penalty)" : ""}`;
    case "trick_cleared":
      return `Trick cleared · ${nameOf(event.nextLeaderPlayerId)} leads next`;
    case "pile_reshuffled":
      return `Reshuffled ${event.cardCount} discard cards into draw pile`;
    case "exchange_started":
      return `Round ${event.roundNumber} King / Beggar exchange started`;
    case "cards_exchanged":
      return `${nameOf(event.fromPlayerId)} exchanged ${event.count} card${event.count === 1 ? "" : "s"} with ${nameOf(event.toPlayerId)}`;
    case "player_finished_round":
      return `${nameOf(event.playerId)} finished #${event.placement}!`;
    case "round_ended":
      return `Round ${event.roundNumber} complete`;
    case "match_started":
    case "match_ended":
    case "effect_triggered":
    case "bet_placed":
    case "blackjack_cards_dealt":
    case "blackjack_action_taken":
    case "dealer_revealed":
    case "poker_blinds_posted":
    case "poker_street_dealt":
    case "poker_action_taken":
    case "hand_settled":
      return null;
  }
}
