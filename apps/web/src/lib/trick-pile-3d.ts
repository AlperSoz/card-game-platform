import type { CardInstance, EngineEvent } from "@talo/engine";

export interface RoundPlayEntry3d {
  playKey: string;
  actorId: string;
  cards: readonly CardInstance[];
  slamIntensity?: number | undefined;
}

export const MAX_ROUND_PILE_PLAYS = 10;
export const MAX_ROUND_PILE_CARDS = 22;

/**
 * Extracts events added after `lastSeenEvent` using reference identity so
 * sliding event buffers (e.g. `.slice(-80)`) never stop delivering new events
 * once the buffer reaches capacity.
 */
export function extractFreshEvents(
  recentEvents: readonly EngineEvent[],
  lastSeenEvent: EngineEvent | null
): EngineEvent[] {
  if (recentEvents.length === 0) return [];
  if (lastSeenEvent === null) return [...recentEvents];
  const idx = recentEvents.lastIndexOf(lastSeenEvent);
  if (idx === -1) return [...recentEvents];
  return recentEvents.slice(idx + 1);
}

export function buildPlaySignature(
  actorId: string,
  cards: readonly CardInstance[]
): string {
  return `${actorId}:${cards.map((c) => c.instanceId).join(",")}`;
}

/**
 * Caps the accumulated round pile to a bounded rolling stack while always
 * retaining the newest play even if it contains more than `maxCards` cards.
 */
export function capRoundPlays3d(
  plays: readonly RoundPlayEntry3d[],
  maxPlays = MAX_ROUND_PILE_PLAYS,
  maxCards = MAX_ROUND_PILE_CARDS
): RoundPlayEntry3d[] {
  if (plays.length === 0) return [];
  const kept: RoundPlayEntry3d[] = [];
  let totalCards = 0;

  for (let i = plays.length - 1; i >= 0; i--) {
    const play = plays[i]!;
    if (kept.length === 0) {
      kept.push(play);
      totalCards += play.cards.length;
      continue;
    }
    if (kept.length >= maxPlays) break;
    if (totalCards + play.cards.length > maxCards) break;
    kept.push(play);
    totalCards += play.cards.length;
  }

  kept.reverse();
  return kept;
}

/**
 * Appends fresh `cards_played` events into the continuous per-round pile,
 * clearing it cleanly when a new round or deck cut begins.
 */
export function appendEventsToRoundPlays3d(
  prev: readonly RoundPlayEntry3d[],
  events: readonly EngineEvent[],
  roundKey: string,
  seqCounter: { current: number }
): RoundPlayEntry3d[] {
  let next = [...prev];
  for (const ev of events) {
    if (ev.type === "round_started" || ev.type === "deck_cut") {
      next = [];
      continue;
    }
    if (ev.type !== "cards_played") continue;

    const baseKey = `${roundKey}:${buildPlaySignature(ev.playerId, ev.cards)}`;
    const last = next[next.length - 1];
    if (last && last.playKey === baseKey) {
      continue;
    }

    const alreadyUsed = next.some(
      (entry) =>
        entry.playKey === baseKey || entry.playKey.startsWith(`${baseKey}#`)
    );
    const playKey = alreadyUsed ? `${baseKey}#${++seqCounter.current}` : baseKey;
    next.push({
      playKey,
      actorId: ev.playerId,
      cards: ev.cards,
      slamIntensity: ev.slamIntensity
    });
  }
  return capRoundPlays3d(next);
}

/**
 * Reconciles `activeTrick.plays` into the accumulated round pile for mid-round
 * reloads, reconnects, or spectator joins where prior events were not observed.
 */
export function reconcileActiveTrickPlays3d(
  roundPlays: readonly RoundPlayEntry3d[],
  activeTrickPlays: readonly {
    playerId: string;
    cards: readonly CardInstance[];
  }[],
  roundKey: string,
  slamByPlaySig: Readonly<Record<string, number>>
): RoundPlayEntry3d[] {
  if (activeTrickPlays.length === 0) return capRoundPlays3d(roundPlays);
  const next = [...roundPlays];
  for (const play of activeTrickPlays) {
    const sig = buildPlaySignature(play.playerId, play.cards);
    const baseKey = `${roundKey}:${sig}`;
    const exists = next.some(
      (entry) =>
        entry.playKey === baseKey || entry.playKey.startsWith(`${baseKey}#`)
    );
    if (!exists) {
      next.push({
        playKey: baseKey,
        actorId: play.playerId,
        cards: play.cards,
        slamIntensity: slamByPlaySig[sig]
      });
    }
  }
  return capRoundPlays3d(next);
}
