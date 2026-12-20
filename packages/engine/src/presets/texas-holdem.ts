import { DEFAULT_TEAM_RULES, type CardTemplate, type GameDefinition } from "../schema.js";

const SUITS = [
  { id: "spades", label: "Spades", color: "black" },
  { id: "hearts", label: "Hearts", color: "red" },
  { id: "diamonds", label: "Diamonds", color: "red" },
  { id: "clubs", label: "Clubs", color: "black" }
] as const;

const RANKS = [
  { rank: "2", label: "2", value: 2 },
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
  { rank: "A", label: "Ace", value: 14 }
] as const;

function buildStandard52Deck(): CardTemplate[] {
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
  return cards;
}

export const TEXAS_HOLDEM_PRESET: GameDefinition = {
  meta: {
    id: "texas_holdem",
    name: "Texas Hold'em",
    description:
      "No-Limit Texas Hold'em with virtual chips, rotating Dealer button, blinds, side pots, and 7-card showdown.",
    version: "1.0.0",
    category: "casino",
    minPlayers: 2,
    maxPlayers: 6
  },
  deck: {
    decksCount: 1,
    cards: buildStandard52Deck()
  },
  zones: {
    drawPile: {
      enabled: true,
      reshuffleDiscardWhenEmpty: false
    },
    playPile: {
      trackHistory: false
    },
    discardPile: {
      enabled: true
    },
    communityBoard: {
      enabled: true,
      maxCards: 5
    },
    dealerHand: {
      enabled: false
    }
  },
  deal: {
    mode: "fixed_count",
    cardsPerPlayer: 2,
    flipInitialPlayCard: false
  },
  turnOrder: {
    initialDirection: 1,
    firstRoundLeader: { mode: "seat_zero" },
    subsequentRoundLeader: "rotate_button"
  },
  playRules: {
    mode: "betting_showdown",
    startingChips: 1000,
    smallBlind: 10,
    bigBlind: 20,
    ante: 0,
    holeCardsCount: 2,
    streets: [
      { id: "preflop", name: "Pre-Flop", dealCommunityCount: 0 },
      { id: "flop", name: "Flop", dealCommunityCount: 3 },
      { id: "turn", name: "Turn", dealCommunityCount: 1 },
      { id: "river", name: "River", dealCommunityCount: 1 }
    ],
    bettingStructure: "no_limit",
    handEvaluator: "poker_best_five",
    minRaiseMode: "last_raise_or_bb",
    headsUpDealerPostsSmallBlind: true
  },
  roundRules: {
    totalRounds: 10,
    endCondition: "hand_settlement",
    betweenRoundsExchange: {
      enabled: false,
      tiers: []
    },
    scoring: {
      mode: "chip_stack"
    }
  },
  houseRules: [
    {
      id: "startingChips",
      label: "Starting Chips",
      description: "Virtual chip stack each player begins the table with.",
      controlType: "select",
      defaultValue: 1000,
      options: [
        { label: "500 chips", value: 500 },
        { label: "1,000 chips", value: 1000 },
        { label: "2,500 chips", value: 2500 }
      ],
      patches: [
        {
          op: "set",
          path: "playRules.startingChips",
          value: "$value"
        }
      ]
    },
    {
      id: "blinds",
      label: "Blinds (SB / BB)",
      description: "Fixed Small Blind and Big Blind posted each hand.",
      controlType: "select",
      defaultValue: "10/20",
      options: [
        { label: "5 / 10", value: "5/10" },
        { label: "10 / 20", value: "10/20" },
        { label: "25 / 50", value: "25/50" }
      ],
      patches: [
        { op: "set", path: "playRules.smallBlind", value: 5, whenValue: "5/10" },
        { op: "set", path: "playRules.bigBlind", value: 10, whenValue: "5/10" },
        { op: "set", path: "playRules.smallBlind", value: 10, whenValue: "10/20" },
        { op: "set", path: "playRules.bigBlind", value: 20, whenValue: "10/20" },
        { op: "set", path: "playRules.smallBlind", value: 25, whenValue: "25/50" },
        { op: "set", path: "playRules.bigBlind", value: 50, whenValue: "25/50" }
      ]
    },
    {
      id: "handsPerSession",
      label: "Hands per Session",
      description: "Number of hands played before final chip standings.",
      controlType: "select",
      defaultValue: 10,
      options: [
        { label: "5 hands", value: 5 },
        { label: "10 hands", value: 10 },
        { label: "20 hands", value: 20 }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.totalRounds",
          value: "$value"
        }
      ]
    }
  ],
  teamRules: {
    ...DEFAULT_TEAM_RULES,
    supported: false
  }
};
