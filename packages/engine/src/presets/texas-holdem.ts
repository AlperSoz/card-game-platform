import { buildStandard52Deck } from "../deck.js";
import {
  DEFAULT_TEAM_RULES,
  type BlindLevel,
  type GameDefinition
} from "../schema.js";

const TOURNAMENT_BLIND_SCHEDULE: BlindLevel[] = [
  { smallBlind: 10, bigBlind: 20, ante: 0 },
  { smallBlind: 15, bigBlind: 30, ante: 0 },
  { smallBlind: 25, bigBlind: 50, ante: 5 },
  { smallBlind: 50, bigBlind: 100, ante: 10 },
  { smallBlind: 75, bigBlind: 150, ante: 15 },
  { smallBlind: 100, bigBlind: 200, ante: 25 },
  { smallBlind: 150, bigBlind: 300, ante: 30 },
  { smallBlind: 250, bigBlind: 500, ante: 50 }
];

export const TEXAS_HOLDEM_PRESET: GameDefinition = {
  meta: {
    id: "texas_holdem",
    name: "Texas Hold'em",
    description:
      "No-Limit Texas Hold'em with Cash Game & Tournament modes, flexible buy-ins, stack matching, rebuys, escalating blinds, side pots, and 7-card showdown.",
    version: "1.1.0",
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
    headsUpDealerPostsSmallBlind: true,
    format: "cash",
    buyIn: {
      policy: "fixed",
      minBuyIn: 400,
      maxBuyIn: 2000
    },
    rebuy: {
      enabled: true,
      maxRebuys: -1,
      allowTopUp: true
    },
    blindSchedule: [],
    handsPerBlindLevel: 0,
    antesStartLevel: 0
  },
  roundRules: {
    totalRounds: 20,
    sessionEndMode: "unlimited",
    endCondition: "hand_settlement",
    betweenRoundsExchange: {
      enabled: false,
      tiers: []
    },
    scoring: {
      mode: "net_profit"
    }
  },
  houseRules: [
    {
      id: "format",
      label: "Format",
      description:
        "Cash Game tracks Net Profit with unlimited hands & rebuys; Tournament escalates blinds until one player remains.",
      controlType: "select",
      defaultValue: "cash",
      options: [
        { label: "Cash Game", value: "cash" },
        { label: "Tournament", value: "tournament" }
      ],
      patches: [
        { op: "set", path: "playRules.format", value: "$value" },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "unlimited",
          whenValue: "cash"
        },
        {
          op: "set",
          path: "roundRules.scoring.mode",
          value: "net_profit",
          whenValue: "cash"
        },
        {
          op: "set",
          path: "playRules.rebuy.enabled",
          value: true,
          whenValue: "cash"
        },
        {
          op: "set",
          path: "playRules.rebuy.allowTopUp",
          value: true,
          whenValue: "cash"
        },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "elimination",
          whenValue: "tournament"
        },
        {
          op: "set",
          path: "roundRules.scoring.mode",
          value: "chip_stack",
          whenValue: "tournament"
        },
        {
          op: "set",
          path: "playRules.buyIn.policy",
          value: "fixed",
          whenValue: "tournament"
        },
        {
          op: "set",
          path: "playRules.rebuy.enabled",
          value: false,
          whenValue: "tournament"
        },
        {
          op: "set",
          path: "playRules.rebuy.allowTopUp",
          value: false,
          whenValue: "tournament"
        },
        {
          op: "set",
          path: "playRules.rebuy.maxRebuys",
          value: 0,
          whenValue: "tournament"
        }
      ]
    },
    {
      id: "startingChips",
      label: "Starting Chips",
      description:
        "Standard virtual chip stack (also scales Cash Game min/max buy-in range to 40%–200%).",
      controlType: "select",
      defaultValue: 1000,
      options: [
        { label: "500", value: 500 },
        { label: "1,000", value: 1000 },
        { label: "2,500", value: 2500 },
        { label: "5,000", value: 5000 }
      ],
      patches: [
        { op: "set", path: "playRules.startingChips", value: "$value" },
        { op: "set", path: "playRules.buyIn.minBuyIn", value: 200, whenValue: 500 },
        { op: "set", path: "playRules.buyIn.maxBuyIn", value: 1000, whenValue: 500 },
        { op: "set", path: "playRules.buyIn.minBuyIn", value: 400, whenValue: 1000 },
        { op: "set", path: "playRules.buyIn.maxBuyIn", value: 2000, whenValue: 1000 },
        { op: "set", path: "playRules.buyIn.minBuyIn", value: 1000, whenValue: 2500 },
        { op: "set", path: "playRules.buyIn.maxBuyIn", value: 5000, whenValue: 2500 },
        { op: "set", path: "playRules.buyIn.minBuyIn", value: 2000, whenValue: 5000 },
        { op: "set", path: "playRules.buyIn.maxBuyIn", value: 10000, whenValue: 5000 }
      ]
    },
    {
      id: "blinds",
      label: "Starting Blinds (SB / BB)",
      description:
        "Base Small Blind and Big Blind. In Tournaments, escalating schedules scale proportionally from this level.",
      controlType: "select",
      defaultValue: "10/20",
      options: [
        { label: "5 / 10", value: "5/10" },
        { label: "10 / 20", value: "10/20" },
        { label: "25 / 50", value: "25/50" },
        { label: "50 / 100", value: "50/100" }
      ],
      patches: [
        { op: "set", path: "playRules.smallBlind", value: 5, whenValue: "5/10" },
        { op: "set", path: "playRules.bigBlind", value: 10, whenValue: "5/10" },
        { op: "set", path: "playRules.smallBlind", value: 10, whenValue: "10/20" },
        { op: "set", path: "playRules.bigBlind", value: 20, whenValue: "10/20" },
        { op: "set", path: "playRules.smallBlind", value: 25, whenValue: "25/50" },
        { op: "set", path: "playRules.bigBlind", value: 50, whenValue: "25/50" },
        { op: "set", path: "playRules.smallBlind", value: 50, whenValue: "50/100" },
        { op: "set", path: "playRules.bigBlind", value: 100, whenValue: "50/100" }
      ]
    },
    {
      id: "buyInRule",
      label: "Buy-In Rule",
      description:
        "Fixed deals everyone the standard stack. Range or Match Stack opens a pre-game buy-in picker.",
      controlType: "select",
      defaultValue: "fixed",
      visibleWhen: { ruleId: "format", equals: "cash" },
      options: [
        { label: "Fixed Stack", value: "fixed" },
        { label: "Range (40%–200%)", value: "range" },
        { label: "Match Chip Leader", value: "match_leader" },
        { label: "Match 2nd Highest", value: "match_second_highest" },
        { label: "Match Table Average", value: "match_average" }
      ],
      patches: [
        { op: "set", path: "playRules.buyIn.policy", value: "$value" }
      ]
    },
    {
      id: "cashRebuys",
      label: "Rebuys & Top-Ups",
      description:
        "Allow busted players to rebuy and short stacks to top up between hands.",
      controlType: "select",
      defaultValue: -1,
      visibleWhen: { ruleId: "format", equals: "cash" },
      options: [
        { label: "Unlimited", value: -1 },
        { label: "None (0)", value: 0 },
        { label: "Up to 2", value: 2 },
        { label: "Up to 5", value: 5 }
      ],
      patches: [
        { op: "set", path: "playRules.rebuy.maxRebuys", value: "$value" },
        { op: "set", path: "playRules.rebuy.enabled", value: false, whenValue: 0 },
        { op: "set", path: "playRules.rebuy.allowTopUp", value: false, whenValue: 0 },
        { op: "set", path: "playRules.rebuy.enabled", value: true, whenValue: -1 },
        { op: "set", path: "playRules.rebuy.allowTopUp", value: true, whenValue: -1 },
        { op: "set", path: "playRules.rebuy.enabled", value: true, whenValue: 2 },
        { op: "set", path: "playRules.rebuy.allowTopUp", value: true, whenValue: 2 },
        { op: "set", path: "playRules.rebuy.enabled", value: true, whenValue: 5 },
        { op: "set", path: "playRules.rebuy.allowTopUp", value: true, whenValue: 5 }
      ]
    },
    {
      id: "cashSessionLength",
      label: "Session Length",
      description:
        "Play unlimited hands until the host ends the session, or cap at a set hand count.",
      controlType: "select",
      defaultValue: "unlimited",
      visibleWhen: { ruleId: "format", equals: "cash" },
      options: [
        { label: "Unlimited (Host Ends)", value: "unlimited" },
        { label: "10 Hands", value: "10" },
        { label: "20 Hands", value: "20" },
        { label: "50 Hands", value: "50" }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "unlimited",
          whenValue: "unlimited"
        },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "fixed_rounds",
          whenValue: "10"
        },
        { op: "set", path: "roundRules.totalRounds", value: 10, whenValue: "10" },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "fixed_rounds",
          whenValue: "20"
        },
        { op: "set", path: "roundRules.totalRounds", value: 20, whenValue: "20" },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "fixed_rounds",
          whenValue: "50"
        },
        { op: "set", path: "roundRules.totalRounds", value: 50, whenValue: "50" }
      ]
    },
    {
      id: "blindSpeed",
      label: "Blind Schedule",
      description:
        "How often Tournament blinds step up automatically across 8 escalating levels.",
      controlType: "select",
      defaultValue: "standard",
      visibleWhen: { ruleId: "format", equals: "tournament" },
      options: [
        { label: "Off (Fixed)", value: "off" },
        { label: "Turbo (3 hands)", value: "turbo" },
        { label: "Standard (5 hands)", value: "standard" },
        { label: "Deep (8 hands)", value: "deep" }
      ],
      patches: [
        { op: "set", path: "playRules.handsPerBlindLevel", value: 0, whenValue: "off" },
        { op: "set", path: "playRules.blindSchedule", value: [], whenValue: "off" },
        { op: "set", path: "playRules.handsPerBlindLevel", value: 3, whenValue: "turbo" },
        {
          op: "set",
          path: "playRules.blindSchedule",
          value: TOURNAMENT_BLIND_SCHEDULE,
          whenValue: "turbo"
        },
        {
          op: "set",
          path: "playRules.handsPerBlindLevel",
          value: 5,
          whenValue: "standard"
        },
        {
          op: "set",
          path: "playRules.blindSchedule",
          value: TOURNAMENT_BLIND_SCHEDULE,
          whenValue: "standard"
        },
        { op: "set", path: "playRules.handsPerBlindLevel", value: 8, whenValue: "deep" },
        {
          op: "set",
          path: "playRules.blindSchedule",
          value: TOURNAMENT_BLIND_SCHEDULE,
          whenValue: "deep"
        }
      ]
    },
    {
      id: "tournamentAntes",
      label: "Tournament Antes",
      description:
        "Introduce proportional antes from Level 3 onward to keep action moving.",
      controlType: "boolean",
      defaultValue: true,
      visibleWhen: { ruleId: "format", equals: "tournament" },
      patches: [
        { op: "set", path: "playRules.antesStartLevel", value: 3, whenValue: true },
        { op: "set", path: "playRules.antesStartLevel", value: 0, whenValue: false }
      ]
    },
    {
      id: "tournamentRebuys",
      label: "Early Rebuys",
      description:
        "Freezeout eliminates busted players immediately; optional early rebuys close after Level 3.",
      controlType: "select",
      defaultValue: 0,
      visibleWhen: { ruleId: "format", equals: "tournament" },
      options: [
        { label: "Freezeout (0)", value: 0 },
        { label: "1 Early (Lvl 1–3)", value: 1 },
        { label: "2 Early (Lvl 1–3)", value: 2 }
      ],
      patches: [
        { op: "set", path: "playRules.rebuy.maxRebuys", value: "$value" },
        { op: "set", path: "playRules.rebuy.enabled", value: false, whenValue: 0 },
        { op: "set", path: "playRules.rebuy.enabled", value: true, whenValue: 1 },
        { op: "set", path: "playRules.rebuy.maxBlindLevel", value: 3, whenValue: 1 },
        { op: "set", path: "playRules.rebuy.enabled", value: true, whenValue: 2 },
        { op: "set", path: "playRules.rebuy.maxBlindLevel", value: 3, whenValue: 2 }
      ]
    },
    {
      id: "tournamentEnd",
      label: "Tournament End",
      description:
        "Play until one player holds all chips, or cap the tournament at a max hand limit.",
      controlType: "select",
      defaultValue: "elimination",
      visibleWhen: { ruleId: "format", equals: "tournament" },
      options: [
        { label: "Last Standing", value: "elimination" },
        { label: "20 Hands", value: "20" },
        { label: "50 Hands", value: "50" }
      ],
      patches: [
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "elimination",
          whenValue: "elimination"
        },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "fixed_rounds",
          whenValue: "20"
        },
        { op: "set", path: "roundRules.totalRounds", value: 20, whenValue: "20" },
        {
          op: "set",
          path: "roundRules.sessionEndMode",
          value: "fixed_rounds",
          whenValue: "50"
        },
        { op: "set", path: "roundRules.totalRounds", value: 50, whenValue: "50" }
      ]
    }
  ],
  teamRules: {
    ...DEFAULT_TEAM_RULES,
    supported: false
  }
};
