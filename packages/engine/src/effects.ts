import type { CardEffect } from "./schema.js";
import type { CardInstance } from "./types.js";

export function cardHasEffect(
  card: CardInstance,
  effectType: CardEffect["type"]
): boolean {
  return card.effects.some((effect) => effect.type === effectType);
}

export function cardsHaveEffect(
  cards: readonly CardInstance[],
  effectType: CardEffect["type"]
): boolean {
  return cards.some((card) => cardHasEffect(card, effectType));
}

export function extractEffects(cards: readonly CardInstance[]): CardEffect[] {
  const effects: CardEffect[] = [];
  for (const card of cards) {
    for (const effect of card.effects) {
      effects.push(effect);
    }
  }
  return effects;
}

export function topCardsFormFourOfRank(playPile: readonly CardInstance[]): boolean {
  if (playPile.length < 4) {
    return false;
  }
  const start = playPile.length - 4;
  const firstRank = playPile[start]?.rank;
  if (!firstRank) {
    return false;
  }
  for (let i = start + 1; i < playPile.length; i++) {
    if (playPile[i]?.rank !== firstRank) {
      return false;
    }
  }
  return true;
}
