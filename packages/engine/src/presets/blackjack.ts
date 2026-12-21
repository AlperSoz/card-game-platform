import { buildStandard52Deck } from "../deck.js";
import { DEFAULT_TEAM_RULES, type GameDefinition } from "../schema.js";

export const BLACKJACK_PRESET: GameDefinition = {
  meta: {
    id: "blackjack",
    name: "Blackjack",
    description:
      "Classic casino 21 against the Dealer with virtual chips, 3:2 natural payouts, doubling, and pair splits.",
    version: "1.0.0",
    category: "casino",
    minPlayers: 1,
    maxPlayers: 6
  },
  deck: {
    decksCount: 4,
    cards: buildStandard52Deck()
  },
  zones: {
    drawPile: {
      enabled: true,
      reshuffleDiscardWhenEmpty: true
    },
    playPile: {
      trackHistory: false
    },
    discardPile: {
      enabled: true
    },
    communityBoard: {
      enabled: false,
      maxCards: 0
    },
    dealerHand: {
      enabled: true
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
    subsequentRoundLeader: "seat_zero"
  },
  playRules: {
    mode: "blackjack_table",
    startingChips: 1000,
    minBet: 20,
    maxBet: 500,
    blackjackPayoutRatio: 1.5,
    dealerHitsSoft17: false,
    allowDoubleDown: true,
    allowDoubleAfterSplit: true,
    allowSplit: true,
    maxHandsPerSeat: 2,
    splitMatchingRule: "same_value",
    dealerPeeksForBlackjack: true,
    reshuffleThresholdRatio: 0.25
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
      description: "Virtual chip stack each player begins the session with.",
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
      id: "minBet",
      label: "Minimum Bet",
      description: "Smallest wager allowed per hand.",
      controlType: "select",
      defaultValue: 20,
      options: [
        { label: "10 chips", value: 10 },
        { label: "20 chips", value: 20 },
        { label: "50 chips", value: 50 },
        { label: "100 chips", value: 100 }
      ],
      patches: [
        {
          op: "set",
          path: "playRules.minBet",
          value: "$value"
        }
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
    },
    {
      id: "shoeDecks",
      label: "Shoe Decks",
      description: "Number of 52-card decks shuffled into the dealer shoe.",
      controlType: "select",
      defaultValue: 4,
      options: [
        { label: "1 deck", value: 1 },
        { label: "2 decks", value: 2 },
        { label: "4 decks", value: 4 },
        { label: "6 decks", value: 6 }
      ],
      patches: [
        {
          op: "set",
          path: "deck.decksCount",
          value: "$value"
        }
      ]
    },
    {
      id: "dealerHitsSoft17",
      label: "Dealer Hits Soft 17",
      description:
        "When enabled, the Dealer draws another card on a soft 17 (Ace + 6).",
      controlType: "boolean",
      defaultValue: false,
      patches: [
        {
          op: "set",
          path: "playRules.dealerHitsSoft17",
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
