import type { CardTemplate, GameDefinition } from "./schema.js";
import type { CardInstance } from "./types.js";

export const STANDARD_SUITS = [
  { id: "spades", label: "Spades", color: "black" },
  { id: "hearts", label: "Hearts", color: "red" },
  { id: "diamonds", label: "Diamonds", color: "red" },
  { id: "clubs", label: "Clubs", color: "black" }
] as const;

export const STANDARD_RANKS = [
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

export function buildStandard52Deck(): CardTemplate[] {
  const cards: CardTemplate[] = [];
  for (const suit of STANDARD_SUITS) {
    for (const r of STANDARD_RANKS) {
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

export function buildDeckInstances(definition: GameDefinition): CardInstance[] {
  const deck: CardInstance[] = [];
  for (let d = 1; d <= definition.deck.decksCount; d++) {
    for (const template of definition.deck.cards) {
      for (let copy = 1; copy <= template.count; copy++) {
        deck.push({
          instanceId: `${template.id}#${d}-${copy}`,
          templateId: template.id,
          name: template.name,
          rank: template.rank,
          rankValue: template.rankValue,
          suit: template.suit,
          color: template.color,
          effects: template.effects.map((e) => ({ ...e })),
          tags: [...template.tags],
          ...(template.artIcon !== undefined ? { artIcon: template.artIcon } : {})
        });
      }
    }
  }
  return deck;
}
