import { buildStandard52Deck } from "../deck.js";
import type { CardTemplate, GameDefinition } from "../schema.js";

function buildPresidentDeck(): CardTemplate[] {
  return buildStandard52Deck().map((card) => {
    // Rank order: 3 (3) < ... < A (14) < 2 (15)
    const isTwo = card.rank === "2";
    const rankValue = isTwo ? 15 : card.rankValue;
    if (isTwo) {
      return {
        ...card,
        rankValue,
        effects: [{ type: "clear_pile" }, { type: "burn_on_four_of_rank" }],
        tags: ["standard", "clear_card"],
        artIcon: "clear_flame"
      };
    }
    return {
      ...card,
      rankValue,
      effects: [{ type: "burn_on_four_of_rank" }],
      tags: ["standard"]
    };
  });
}

export const PRESIDENT_PRESET: GameDefinition = {
  meta: {
    id: "president",
    name: "President",
    description:
      "Fast climbing game (3 low to 2 high). Match singles, pairs, triples, or quads; 2s and four-of-a-rank clear the pile, with President/Scum card exchange between rounds.",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6
  },
  deck: {
    decksCount: 1,
    cards: buildPresidentDeck()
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
      cardTemplateId: "3_clubs",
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
        id: "four_of_a_kind",
        kind: "four_of_a_kind",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      }
    ],
    passing: {
      lockoutUntilTrickClear: false,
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
          count: 2,
          minPlayers: 2,
          lowGives: "highest_rank",
          highGives: "any"
        },
        {
          highPlacementIndex: 1,
          lowPlacementIndex: -2,
          count: 1,
          minPlayers: 4,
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
      label: "Rounds",
      description: "Number of rounds played per match.",
      controlType: "select",
      defaultValue: 3,
      options: [
        { label: "1 Round", value: 1 },
        { label: "3 Rounds", value: 3 },
        { label: "5 Rounds", value: 5 }
      ],
      patches: [{ op: "set", path: "roundRules.totalRounds", value: "$value" }]
    },
    {
      id: "cardExchangeEnabled",
      label: "Card Exchange",
      description:
        "Between rounds, last place trades their highest cards to 1st place (and 2nd-last to 2nd in 4+ player games).",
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
      id: "twoClearsPile",
      label: "2s Clear the Pile",
      description:
        "Playing a 2 immediately clears the pile and keeps your lead.",
      controlType: "boolean",
      defaultValue: true,
      applyWhen: false,
      patches: [
        {
          op: "strip_effects_by_tag",
          tag: "clear_card",
          effectType: "clear_pile"
        }
      ]
    },
    {
      id: "lockoutOnPass",
      label: "Lock Out After Passing",
      description:
        "When enabled, passing locks you out until the current trick clears.",
      controlType: "boolean",
      defaultValue: false,
      patches: [
        {
          op: "set",
          path: "playRules.passing.lockoutUntilTrickClear",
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
    sweepBonus: 1,
    teammateExchangeMode: "losing_team_to_winning_team",
    trickControlWhenPartnerFinished: true
  }
};
