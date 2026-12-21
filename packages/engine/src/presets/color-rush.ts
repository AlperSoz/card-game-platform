import type { CardTemplate, GameDefinition } from "../schema.js";

const COLORS = ["red", "blue", "green", "gold"] as const;

function buildColorRushCards(): CardTemplate[] {
  const cards: CardTemplate[] = [];

  for (const color of COLORS) {
    const colorCap = color[0]!.toUpperCase() + color.slice(1);
    for (let n = 0; n <= 9; n++) {
      cards.push({
        id: `${color}_${n}`,
        name: `${colorCap} ${n}`,
        rank: String(n),
        rankValue: n,
        suit: null,
        color,
        count: n === 0 ? 1 : 2,
        effects: [],
        tags: ["number"]
      });
    }

    cards.push(
      {
        id: `${color}_skip`,
        name: `${colorCap} Skip`,
        rank: "SKIP",
        rankValue: 20,
        suit: null,
        color,
        count: 2,
        effects: [{ type: "skip_next", count: 1 }],
        tags: ["action"]
      },
      {
        id: `${color}_reverse`,
        name: `${colorCap} Reverse`,
        rank: "REV",
        rankValue: 21,
        suit: null,
        color,
        count: 2,
        effects: [{ type: "reverse_direction", actsAsSkipInTwoPlayer: true }],
        tags: ["action"]
      },
      {
        id: `${color}_draw2`,
        name: `${colorCap} Draw +2`,
        rank: "DRAW2",
        rankValue: 22,
        suit: null,
        color,
        count: 2,
        effects: [{ type: "force_draw", count: 2, stackable: true }],
        tags: ["action"]
      }
    );
  }

  cards.push(
    {
      id: "wild_color",
      name: "Wild Card",
      rank: "WILD",
      rankValue: 30,
      suit: null,
      color: null,
      count: 4,
      effects: [{ type: "wild" }, { type: "choose_suit", target: "color" }],
      tags: ["wild"],
      artIcon: "wild_prism"
    },
    {
      id: "wild_draw4",
      name: "Wild +4",
      rank: "WILD4",
      rankValue: 32,
      suit: null,
      color: null,
      count: 4,
      effects: [
        { type: "wild" },
        { type: "choose_suit", target: "color" },
        { type: "force_draw", count: 4, stackable: true }
      ],
      tags: ["wild", "wild_draw4"],
      artIcon: "wild_draw_four"
    }
  );

  return cards;
}

export const COLOR_RUSH_PRESET: GameDefinition = {
  meta: {
    id: "color_rush",
    name: "Color Rush",
    description:
      "Fast-paced draw-and-discard preset with Skip, Reverse, Stackable +2, Wild, and Wild +4 cards.",
    version: "1.1.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6
  },
  deck: {
    decksCount: 1,
    cards: buildColorRushCards()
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
    firstRoundLeader: {
      mode: "seat_zero"
    },
    subsequentRoundLeader: "previous_winner"
  },
  playRules: {
    mode: "match_top",
    matchBy: ["color", "rank"],
    allowMultiSameRank: false,
    drawWhenUnableCount: 1,
    allowPlayDrawnCard: true,
    passAfterDraw: true,
    mustDeclareOnWild: "color"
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
      id: "includeWildDraw4",
      label: "Include Wild +4 Cards",
      description:
        "Adds four stackable Wild +4 cards that force the next player to draw four and let you pick the color.",
      controlType: "boolean",
      defaultValue: true,
      applyWhen: false,
      patches: [
        {
          op: "exclude_cards_by_tag",
          tag: "wild_draw4"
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
    sweepBonus: 1,
    teammateExchangeMode: "none",
    trickControlWhenPartnerFinished: false
  }
};
