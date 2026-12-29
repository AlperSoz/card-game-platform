import type { CardTemplate, GameDefinition } from "../schema.js";

const SUITS = [
  { id: "spades", label: "Spades", color: "black" },
  { id: "hearts", label: "Hearts", color: "red" },
  { id: "diamonds", label: "Diamonds", color: "red" },
  { id: "clubs", label: "Clubs", color: "black" }
] as const;

const RANKS = [
  { rank: "3", label: "3", value: 3 },
  { rank: "4", label: "4", value: 4 },
  { rank: "5", label: "5", value: 5 },
  { rank: "6", label: "6", value: 6 },
  { rank: "7", label: "7", value: 7 },
  { rank: "8", label: "8", value: 8 },
  { rank: "9", label: "9", value: 9 },
  { rank: "10", label: "10", value: 10 },
  { rank: "J", label: "Jack", value: 11 },
  { rank: "Q", label: "Queen", value: 12 },
  { rank: "K", label: "King", value: 13 },
  { rank: "A", label: "Ace", value: 14 },
  { rank: "2", label: "2", value: 15 }
] as const;

function buildStandardCards(): CardTemplate[] {
  const cards: CardTemplate[] = [];
  for (const suit of SUITS) {
    for (const r of RANKS) {
      cards.push({
        id: `${r.rank}_${suit.id}`,
        name: `${r.label} of ${suit.label}`,
        rank: r.rank,
        rankValue: r.value,
        suit: suit.id,
        color: suit.color,
        count: 1,
        effects: [],
        tags: ["standard"]
      });
    }
  }

  cards.push(
    {
      id: "joker_black",
      name: "Black Joker",
      rank: "BJ",
      rankValue: 16,
      suit: null,
      color: "black",
      count: 1,
      effects: [],
      tags: ["joker"]
    },
    {
      id: "joker_red",
      name: "Red Joker",
      rank: "RJ",
      rankValue: 17,
      suit: null,
      color: "red",
      count: 1,
      effects: [],
      tags: ["joker"]
    }
  );

  return cards;
}

export const MURLAN_PRESET: GameDefinition = {
  meta: {
    id: "murlan",
    name: "Murlan",
    description:
      "Classic 54-card Albanian climbing game with Four-of-a-Kind & Straight Flush bombs and King/Beggar card exchange.",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6
  },
  deck: {
    decksCount: 1,
    cards: buildStandardCards()
  },
  zones: {
    drawPile: {
      enabled: false,
      reshuffleDiscardWhenEmpty: false
    },
    playPile: {
      trackHistory: true
    },
    discardPile: {
      enabled: true
    },
    communityBoard: {
      enabled: false,
      maxCards: 0
    },
    dealerHand: {
      enabled: false
    }
  },
  deal: {
    mode: "deal_all_evenly",
    flipInitialPlayCard: false,
    deckCut: {
      enabled: true,
      cutter: "previous_loser_or_rotate"
    }
  },
  turnOrder: {
    initialDirection: 1,
    firstRoundLeader: {
      mode: "card_holder",
      cardTemplateId: "3_spades",
      mustIncludeCard: true
    },
    subsequentRoundLeader: "previous_loser"
  },
  playRules: {
    mode: "climb_combo",
    combos: [
      {
        id: "single",
        kind: "single",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "pair",
        kind: "pair",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "triple",
        kind: "triple",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "flanked_triple",
        kind: "flanked_triple",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "step_by_one"
      },
      {
        id: "straight",
        kind: "straight",
        overrideTier: 0,
        minLength: 5,
        mustMatchLength: true,
        overrideComparison: "step_by_one"
      },
      {
        id: "four_of_a_kind",
        kind: "four_of_a_kind",
        overrideTier: 1,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "straight_flush",
        kind: "straight_flush",
        overrideTier: 2,
        minLength: 5,
        mustMatchLength: false,
        overrideComparison: "length_then_high"
      }
    ],
    straightRules: {
      sequenceOrder: [
        "A",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "J",
        "Q",
        "K",
        "A"
      ],
      minLength: 5
    },
    passing: {
      lockoutUntilTrickClear: false,
      clearTrickWhenAllOthersPass: true,
      drawOnPassCount: 0
    }
  },
  roundRules: {
    totalRounds: 3,
    sessionEndMode: "target_points",
    targetPoints: 21,
    endCondition: "until_one_remains",
    betweenRoundsExchange: {
      enabled: true,
      publicReveal: true,
      tiers: [
        {
          highPlacementIndex: 0,
          lowPlacementIndex: -1,
          count: 1,
          minPlayers: 2,
          lowGives: "highest_rank",
          highGives: "any",
          highGivesMaxRankValue: 10
        }
      ],
      exemption: {
        enabled: true,
        requiredTemplateIds: ["joker_black", "joker_red"],
        leaderOnExempt: "high_player",
        label: "Double-Joker Immunity"
      }
    },
    handArrange: {
      enabled: true,
      durationSeconds: 7
    },
    roundSummary: {
      enabled: true,
      durationSeconds: 3.5
    },
    scoring: {
      mode: "placement_points"
    }
  },
  houseRules: [
    {
      id: "matchEndMode",
      label: "Win Condition",
      description: "Play first to a target score or a fixed number of rounds.",
      controlType: "select",
      defaultValue: "target_points",
      options: [
        { label: "Target Points", value: "target_points" },
        { label: "Fixed Rounds", value: "fixed_rounds" }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "$value"
        }
      ]
    },
    {
      id: "targetPoints",
      label: "Target Points",
      description: "First player (or team in 2v2) to reach this score wins the match.",
      controlType: "number",
      defaultValue: 21,
      min: 5,
      max: 100,
      step: 1,
      visibleWhen: {
        ruleId: "matchEndMode",
        equals: "target_points"
      },
      options: [
        { label: "11", value: 11 },
        { label: "15", value: 15 },
        { label: "21", value: 21 },
        { label: "31", value: 31 }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.targetPoints",
          value: "$value"
        }
      ]
    },
    {
      id: "rounds",
      label: "Match Rounds",
      description: "Number of rounds played per match.",
      controlType: "select",
      defaultValue: 3,
      visibleWhen: {
        ruleId: "matchEndMode",
        equals: "fixed_rounds"
      },
      options: [
        { label: "1 Round (Quick)", value: 1 },
        { label: "3 Rounds (Standard)", value: 3 },
        { label: "5 Rounds (Extended)", value: 5 }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.totalRounds",
          value: "$value"
        }
      ]
    },
    {
      id: "cardExchangeEnabled",
      label: "King / Beggar Exchange",
      description:
        "Between rounds, last place gives their highest card to 1st place in exchange for a 3–10 card.",
      controlType: "boolean",
      defaultValue: true,
      patches: [
        {
          op: "set",
          path: "roundRules.betweenRoundsExchange.enabled",
          value: "$value"
        }
      ]
    },
    {
      id: "doubleJokerImmunity",
      label: "Double-Joker Immunity",
      description:
        "If the Beggar is dealt both Red and Black Jokers, the exchange is cancelled and the King leads instead.",
      controlType: "boolean",
      defaultValue: true,
      visibleWhen: {
        ruleId: "cardExchangeEnabled",
        equals: true
      },
      patches: [
        {
          op: "set",
          path: "roundRules.betweenRoundsExchange.exemption.enabled",
          value: "$value"
        }
      ]
    },
    {
      id: "bombsEnabled",
      label: "Bombs (4-of-a-Kind & Straight Flush)",
      description:
        "Allow 4-of-a-Kind and Straight Flush bombs to beat lower-tier plays anytime.",
      controlType: "boolean",
      defaultValue: true,
      applyWhen: false,
      patches: [
        {
          op: "set_combo_tier",
          comboKind: "four_of_a_kind",
          overrideTier: 0
        },
        {
          op: "set_combo_tier",
          comboKind: "straight_flush",
          overrideTier: 0
        }
      ]
    },
    {
      id: "minStraightLength",
      label: "Minimum Straight Length",
      description: "Minimum consecutive cards required for straights.",
      controlType: "select",
      defaultValue: 5,
      options: [
        { label: "5 Cards (Classic)", value: 5 },
        { label: "3 Cards (Fast)", value: 3 }
      ],
      patches: [
        {
          op: "set",
          path: "playRules.straightRules.minLength",
          value: "$value"
        },
        {
          op: "set_combo_min_length",
          comboKind: "straight",
          minLength: "$value"
        },
        {
          op: "set_combo_min_length",
          comboKind: "straight_flush",
          minLength: "$value"
        }
      ]
    },
    {
      id: "lockoutOnPass",
      label: "Lock Out on Pass",
      description:
        "Players who pass cannot play again until the current trick clears.",
      controlType: "boolean",
      defaultValue: false,
      patches: [
        {
          op: "set",
          path: "playRules.passing.lockoutUntilTrickClear",
          value: "$value"
        }
      ]
    },
    {
      id: "decksCount",
      label: "Deck Count",
      description: "Play with a single 54-card deck or double 108-card deck.",
      controlType: "select",
      defaultValue: 1,
      options: [
        { label: "1 Deck", value: 1 },
        { label: "2 Decks", value: 2 }
      ],
      patches: [
        {
          op: "set",
          path: "deck.decksCount",
          value: "$value"
        }
      ]
    }
  ],
  teamRules: {
    supported: true,
    allowedTeamCounts: [2, 3],
    playersPerTeam: { min: 2, max: 3 },
    seatingArrangement: "alternating",
    roundEndCondition: "all_members_of_one_team_out",
    scoringMode: "combined_team_points",
    sweepBonus: 2,
    teammateExchangeMode: "placement_order",
    trickControlWhenPartnerFinished: true
  }
};
