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
    minPlayers: number;   // >= 2
    maxPlayers: number;   // >= minPlayers
  },
  deck: {
    decksCount: number;   // 1..4
    cards: CardTemplate[];
  },
  zones: {
    drawPile: { enabled: boolean; reshuffleDiscardWhenEmpty: boolean };
    playPile: { trackHistory: boolean };
    discardPile: { enabled: boolean };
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
      | "seat_zero";
  },
  playRules: ClimbComboPlayRules | MatchTopPlayRules;
  roundRules: {
    totalRounds: number; // >= 1
    endCondition: "until_one_remains" | "single_winner";
    betweenRoundsExchange: {
      enabled: boolean;
      tiers: ExchangeTier[];
    };
    scoring: {
      mode: "placement_points" | "hand_penalty_sum" | "wins_only";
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

Each `HouseRuleDefinition` describes a lobby UI control (`"boolean" | "number" | "select"`) plus `patches: HouseRulePatch[]` and optional `applyWhen`:
- `{ op: "set", path: "dot.path", value: unknown }` (use `"$value"` to substitute the selected rule value)
- `{ op: "set_combo_tier", comboKind, overrideTier }`
- `{ op: "set_combo_min_length", comboKind, minLength: number | "$value" }`
- `{ op: "exclude_cards_by_tag", tag }`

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
  placements: Array<{
    playerId: string;
    displayName: string;
    placement: number; // 1..N
    score: number;
    roundPlacements: number[];
  }>;
}
```
