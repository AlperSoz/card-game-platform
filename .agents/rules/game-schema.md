---
trigger: model_decision
description: Full declarative JSON game schema specification, card effect tags, combo/bomb tier rules, and house-rule override format for packages/engine. Load when modifying the engine, game presets, or the Custom Game Builder.
---

# Declarative Game Schema Specification (`@talo/engine`)

All games, house-rule overrides, and user-created custom games execute through `GameDefinitionSchema` (`packages/engine/src/schema.ts`). Core engine modules (`reducer.ts`, `combos.ts`, `effects.ts`, `visibility.ts`, `house-rules.ts`) MUST remain 100% game-agnostic.

---

## 1. Top-Level `GameDefinition`

```ts
{
  meta: {
    id: string;           // Unique preset identifier
    name: string;         // Display name
    description: string;
    version: string;      // Semver string (e.g. "1.0.0")
    category: "classic" | "casino"; // Optional in JSON (default "classic")
    minPlayers: number;   // >= 1 for blackjack_table, >= 2 for all other modes
    maxPlayers: number;   // >= minPlayers
  },
  deck: {
    decksCount: number;   // 1..8 (supports 1-6 deck casino shoes)
    cards: CardTemplate[];
  },
  zones: {
    drawPile: { enabled: boolean; reshuffleDiscardWhenEmpty: boolean };
    playPile: { trackHistory: boolean };
    discardPile: { enabled: boolean };
    communityBoard: { enabled: boolean; maxCards: number }; // Optional default disabled
    dealerHand: { enabled: boolean };                       // Optional default disabled
  },
  deal: {
    mode: "deal_all_evenly" | "fixed_count";
    cardsPerPlayer?: number; // Required when mode === "fixed_count"
    flipInitialPlayCard: boolean;
  },
  turnOrder: {
    initialDirection: 1 | -1;
    firstRoundLeader:
      | { mode: "card_holder"; cardTemplateId: string; mustIncludeCard: boolean }
      | { mode: "seat_zero" }
      | { mode: "random" };
    subsequentRoundLeader:
      | "previous_loser"
      | "previous_winner"
      | "card_holder"
      | "seat_zero"
      | "rotate_button";
  },
  playRules:
    | ClimbComboPlayRules
    | MatchTopPlayRules
    | BlackjackTablePlayRules
    | BettingShowdownPlayRules;
  roundRules: {
    totalRounds: number; // >= 1
    sessionEndMode: "fixed_rounds" | "unlimited" | "elimination"; // Optional default "fixed_rounds"
    endCondition: "until_one_remains" | "single_winner" | "hand_settlement";
    betweenRoundsExchange: {
      enabled: boolean;
      tiers: ExchangeTier[];
    };
    scoring: {
      mode: "placement_points" | "hand_penalty_sum" | "wins_only" | "chip_stack" | "net_profit";
    };
  },
  houseRules: HouseRuleDefinition[];
}
```

---

## 2. Card Templates & Special Effect Tags

Each `CardTemplate` defines:
- `id`: unique template ID (e.g. `"3_spades"`, `"joker_red"`, `"wild_color"`)
- `name`: human-readable label
- `rank`: string rank token (e.g. `"3"`, `"A"`, `"2"`, `"BJ"`, `"RJ"`, `"SKIP"`, `"WILD"`)
- `rankValue`: integer comparison rank (higher = stronger in combos/highest-card checks)
- `suit`: string or `null`
- `color`: string or `null`
- `count`: integer >= 1 (copies per deck)
- `tags`: string[] (used for declarative filtering such as `["joker"]`)
- `effects`: `CardEffect[]`
- `artIcon?`: optional `"auto" | "skip" | "reverse" | "draw_two" | "draw_four" | "wild_prism" | "wild_draw_four" | "clear_flame" | "burn_quad" | "star" | "shield" | "crown"` (overrides auto-derived SVG action artwork on `PlayingCard`)

Supported `CardEffect` union:

| `type` | Parameters | Behavior |
|---|---|---|
| `"wild"` | — | Matches any card in `match_top` mode |
| `"choose_suit"` | `target: "suit" \| "color"` | Requires `declaredSuit` or `declaredColor` on `play_cards` |
| `"clear_pile"` | — | Moves `playPile` to `discardPile`, clears `activeTrick` & pass locks, keeps lead |
| `"skip_next"` | `count: number` (default `1`) | Advances turn past `count` active players |
| `"reverse_direction"` | `actsAsSkipInTwoPlayer: boolean` | Flips `direction` (`1` ↔ `-1`); acts as skip when 2 active players remain |
| `"force_draw"` | `count: number`, `stackable: boolean` | Adds `count` to `pendingDrawPenalty` (next player draws or stacks) |
| `"burn_on_four_of_rank"` | — | Clears pile when top 4 cards of `playPile` share the same `rank` |

---

## 3. `playRules` Modes

### Mode A: `"climb_combo"` (Murlan, President, Big Two)
- `combos`: array of `ComboRule`:
  - `id`: string
  - `kind`: `"single" | "pair" | "triple" | "four_of_a_kind" | "straight" | "straight_flush"`
  - `overrideTier`: integer `>= 0` (higher tier ALWAYS beats any lower tier; e.g., `0` = normal, `1` = 4-of-a-kind bomb, `2` = straight flush bomb)
  - `minLength?`: optional min card count (combined with `straightRules.minLength`)
  - `mustMatchLength`: boolean (default `true`)
  - `overrideComparison`: `"strict_length_then_high" | "length_then_high"`
- `straightRules?`:
  - `sequenceOrder`: ordered rank tokens (e.g. `["A","2","3","4","5","6","7","8","9","10","J","Q","K","A"]` allows `A-2-3-4-5` and `10-J-Q-K-A` while forbidding `J-Q-K-A-2` and excluding ranks omitted from the array)
  - `minLength`: integer `>= 2`
- `passing`:
  - `lockoutUntilTrickClear`: if `true`, passed players cannot play again until the trick clears; if `false`, passed list resets on the next play
  - `clearTrickWhenAllOthersPass`: clears trick back to `lastPlayedBy` (or next active player clockwise if `lastPlayedBy` emptied their hand)
  - `drawOnPassCount`: optional cards drawn on pass when `drawPile.enabled`

### Mode B: `"match_top"` (Uno / Crazy Eights-style)
- `matchBy`: non-empty subset of `["suit", "rank", "color"]`
- `allowMultiSameRank`: allow playing multiple cards of the same rank together
- `drawWhenUnableCount`: cards drawn on `draw_card`
- `allowPlayDrawnCard`: keeps turn on player after non-penalty draw
- `passAfterDraw`: allows `pass` after drawing
- `mustDeclareOnWild`: `"suit" | "color" | "none"`

### Mode C: `"blackjack_table"` (House-Banked Casino 21)
- Virtual bankrolls: `startingChips`, `minBet`, `maxBet`, `blackjackPayoutRatio` (default `1.5` for 3:2 naturals).
- Dealer & table rules: `dealerHitsSoft17`, `dealerPeeksForBlackjack`, `reshuffleThresholdRatio` (shoe rebuild trigger between hands).
- Player options: `allowDoubleDown`, `allowDoubleAfterSplit`, `allowSplit`, `maxHandsPerSeat` (default `2`), `splitMatchingRule` (`"same_value" | "same_rank"`).
- Rebuys & unlimited sessions: `rebuy: { enabled, maxRebuys (-1 = unlimited) }`; supports `sessionEndMode: "unlimited"` with `rebuy`, `cash_out`, and host `end_session` (immediate between hands, deferred mid-hand).
- Phases: `"betting"` (`place_bet`) → `"playing"` (`blackjack_action`: `hit | stand | double_down | split`) → `"hand_settlement"` (`next_hand | rebuy | cash_out`) → `"finished"`.
- Hidden-card isolation: While `dealerHoleCardHidden === true`, `filterStateForPlayer` exposes only `dealerHand.slice(0, 1)` in `dealerVisibleCards`, `dealerCardCount`, and `dealerVisibleValue` computed from visible cards only.

### Mode D: `"betting_showdown"` (No-Limit Texas Hold'em & Community-Board Poker)
- Virtual bankrolls & blinds: `startingChips`, `smallBlind`, `bigBlind`, `ante`, `holeCardsCount`, `headsUpDealerPostsSmallBlind`.
- Cash Game & Tournament freedom: `format: "cash" | "tournament"`, `buyIn: { policy: "fixed" | "range" | "match_leader" | "match_second_highest" | "match_average", minBuyIn?, maxBuyIn? }`, `rebuy: { enabled, maxRebuys (-1 = unlimited), allowTopUp, maxBlindLevel? }`, `blindSchedule: Array<{ smallBlind, bigBlind, ante }>`, `handsPerBlindLevel`, `antesStartLevel`. Non-fixed Cash Games start in `"buy_in"` phase; escalating Tournament schedules scale proportionally from `smallBlind`/`bigBlind`.
- Declarative streets: `streets: Array<{ id, name, dealCommunityCount }>` (Hold'em: Pre-Flop `0`, Flop `3`, Turn `1`, River `1`).
- Betting & evaluation: `bettingStructure: "no_limit"`, `handEvaluator: "poker_best_five"`, `minRaiseMode: "last_raise_or_bb"`.
- Intents: `buy_in`, `poker_action` (`fold | check | call | bet | raise | all_in` with optional integer `amount`), `next_hand`, `rebuy` (bust rebuy or active top-up delta), `cash_out` (immediate in settlement or deferred mid-hand), `end_session` (host-only on server; immediate between hands or deferred mid-hand).
- Standard No-Limit invariants: short all-ins `< minRaiseDelta` do not reopen raising for players who already acted; multi-way all-in side pots via `calculateSidePots` / `distributeSidePots` with clockwise odd-chip distribution from left of Dealer button; 5–7 card evaluation via `evaluateBestPokerHand` (High Card through Royal Flush + wheel straight `A-2-3-4-5`).
- Hidden-card isolation: Opponents' hole cards are never exposed during active streets; `revealedHands` is populated only during `"hand_settlement"` / `"finished"` and only for non-folded showdown contenders.

---

## 4. Between-Rounds Card Exchange

`ExchangeTier`:
- `highPlacementIndex`: `0` = 1st place
- `lowPlacementIndex`: `-1` = last place (negative index from end)
- `count`: number of cards swapped
- `minPlayers`: minimum player count for this tier
- `lowGives`: `"highest_rank"` (validated with tie-aware multiset check)
- `highGives`: `"any"`

---

## 5. Declarative House Rules (`houseRules`)

Each `HouseRuleDefinition` describes a lobby UI control (`"boolean" | "number" | "select"`) plus `patches: HouseRulePatch[]`, optional `visibleWhen: { ruleId, equals }` (hides the control & skips its patches when the referenced rule does not match), and optional `applyWhen` (rule-level) or `whenValue` (per-patch conditional matching so a single select rule like `blinds: "5/10" | "10/20" | "25/50"` can patch multiple fields):
- `{ op: "set", path: "dot.path", value: unknown }` (use `"$value"` to substitute the selected rule value)
- `{ op: "set_combo_tier", comboKind, overrideTier }`
- `{ op: "set_combo_min_length", comboKind, minLength: number | "$value" }`
- `{ op: "exclude_cards_by_tag", tag }`
- `{ op: "strip_effects_by_tag", tag }` (clears `effects` on matching templates without removing cards from the deck)

Apply overrides via `applyHouseRules(baseDefinition, overrides)` which deep-clones, applies patches, and re-validates through `GameDefinitionSchema.parse()`.

---

## 6. `MatchResult` Contract (Ranked-Ready)

Emitted by `applyIntent` when `phase === "finished"`:
```ts
{
  matchId: string;
  presetId: string;
  presetName: string;
  presetVersion: string;
  houseRulesApplied: Record<string, boolean | number | string>;
  startedAt: string;
  finishedAt: string;
  roundsPlayed: number;
  placements: Array<{ // length >= 1 (supports solo 1vDealer Blackjack)
    playerId: string;
    displayName: string;
    placement: number; // 1..N
    score: number;
    roundPlacements: number[];
  }>;
}
```
