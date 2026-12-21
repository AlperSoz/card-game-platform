import { buildStandard52Deck } from "../deck.js";
import type { CardTemplate, GameDefinition } from "../schema.js";

function buildCrazyEightsDeck(): CardTemplate[] {
  return buildStandard52Deck().map((card) => {
    if (card.rank === "8") {
      return {
        ...card,
        effects: [{ type: "wild" }, { type: "choose_suit", target: "suit" }],
        tags: ["standard", "wild"],
        artIcon: "wild_prism"
      };
    }
    if (card.rank === "2") {
      return {
        ...card,
        effects: [{ type: "force_draw", count: 2, stackable: true }],
        tags: ["standard", "optional_action"],
        artIcon: "draw_two"
      };
    }
    if (card.rank === "J") {
      return {
        ...card,
        effects: [{ type: "skip_next", count: 1 }],
        tags: ["standard", "optional_action"],
        artIcon: "skip"
      };
    }
    if (card.rank === "Q") {
      return {
        ...card,
        effects: [{ type: "reverse_direction", actsAsSkipInTwoPlayer: true }],
        tags: ["standard", "optional_action"],
        artIcon: "reverse"
      };
    }
    return card;
  });
}

export const CRAZY_EIGHTS_PRESET: GameDefinition = {
  meta: {
    id: "crazy_eights",
    name: "Crazy Eights",
    description:
      "Classic shedding game on a 52-card deck. Eights are wild with suit choice; toggle 2 (+2), J (Skip), and Q (Reverse) action cards.",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6
  },
  deck: {
    decksCount: 1,
    cards: buildCrazyEightsDeck()
  },
  zones: {
    drawPile: {
      enabled: true,
      reshuffleDiscardWhenEmpty: true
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
    mode: "fixed_count",
    cardsPerPlayer: 7,
    flipInitialPlayCard: true
  },
  turnOrder: {
    initialDirection: 1,
    firstRoundLeader: { mode: "seat_zero" },
    subsequentRoundLeader: "previous_winner"
  },
  playRules: {
    mode: "match_top",
    matchBy: ["suit", "rank"],
    allowMultiSameRank: false,
    drawWhenUnableCount: 1,
    allowPlayDrawnCard: true,
    passAfterDraw: true,
    mustDeclareOnWild: "suit"
  },
  roundRules: {
    totalRounds: 1,
    sessionEndMode: "fixed_rounds",
    endCondition: "single_winner",
    betweenRoundsExchange: {
      enabled: false,
      tiers: []
    },
    scoring: {
      mode: "placement_points"
    }
  },
  houseRules: [
    {
      id: "rounds",
      label: "Rounds",
      description: "Number of rounds played per match.",
      controlType: "select",
      defaultValue: 1,
      options: [
        { label: "1 Round", value: 1 },
        { label: "3 Rounds", value: 3 },
        { label: "5 Rounds", value: 5 }
      ],
      patches: [{ op: "set", path: "roundRules.totalRounds", value: "$value" }]
    },
    {
      id: "cardsPerPlayer",
      label: "Starting Hand",
      description: "Cards dealt to each player at the start of every round.",
      controlType: "select",
      defaultValue: 7,
      options: [
        { label: "5 Cards", value: 5 },
        { label: "7 Cards", value: 7 },
        { label: "8 Cards", value: 8 }
      ],
      patches: [{ op: "set", path: "deal.cardsPerPlayer", value: "$value" }]
    },
    {
      id: "actionCards",
      label: "Action Cards (2 / J / Q)",
      description:
        "2s force Draw +2 (stackable), Jacks skip the next player, and Queens reverse turn order.",
      controlType: "boolean",
      defaultValue: true,
      applyWhen: false,
      patches: [{ op: "strip_effects_by_tag", tag: "optional_action" }]
    }
  ],
  teamRules: {
    supported: true,
    allowedTeamCounts: [2, 3],
    playersPerTeam: { min: 2, max: 3 },
    seatingArrangement: "alternating",
    roundEndCondition: "all_members_of_one_team_out",
    scoringMode: "combined_team_points",
    sweepBonus: 1,
    teammateExchangeMode: "none",
    trickControlWhenPartnerFinished: false
  }
};
