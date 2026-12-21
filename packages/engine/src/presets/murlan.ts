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
    flipInitialPlayCard: false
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
        id: "straight",
        kind: "straight",
        overrideTier: 0,
        minLength: 5,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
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
      lockoutUntilTrickClear: true,
      clearTrickWhenAllOthersPass: true,
      drawOnPassCount: 0
    }
  },
  roundRules: {
    totalRounds: 3,
    sessionEndMode: "fixed_rounds",
    endCondition: "until_one_remains",
    betweenRoundsExchange: {
      enabled: true,
      tiers: [
        {
          highPlacementIndex: 0,
          lowPlacementIndex: -1,
          count: 1,
          minPlayers: 2,
          lowGives: "highest_rank",
          highGives: "any"
        }
      ]
    },
    scoring: {
      mode: "placement_points"
    }
  },
  houseRules: [
    {
      id: "rounds",
      label: "Match Rounds",
      description: "Number of rounds played per match.",
      controlType: "select",
      defaultValue: 3,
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
        "Between rounds, last place gives their highest card to 1st place in exchange for any card.",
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
      id: "includeJokers",
      label: "Include Jokers",
      description: "Include Black & Red Jokers in the deck (54 vs 52 cards).",
      controlType: "boolean",
      defaultValue: true,
      applyWhen: false,
      patches: [
        {
          op: "exclude_cards_by_tag",
          tag: "joker"
        }
      ]
    },
    {
      id: "forceThreeOfSpadesStart",
      label: "Must Play 3♠ on Opening Turn",
      description: "Round 1 leader must include the 3 of Spades in their first play.",
      controlType: "boolean",
      defaultValue: true,
      patches: [
        {
          op: "set",
          path: "turnOrder.firstRoundLeader.mustIncludeCard",
          value: "$value"
        }
      ]
    },
    {
      id: "lockoutOnPass",
      label: "Lock Out on Pass",
      description:
        "Players who pass cannot play again until the current trick clears.",
      controlType: "boolean",
      defaultValue: true,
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
    teammateExchangeMode: "losing_team_to_winning_team",
    trickControlWhenPartnerFinished: true
  }
};
