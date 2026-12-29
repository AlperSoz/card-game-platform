import { applyIntent, type MatchState } from "../../src/index.js";

export function advanceMurlanPreRound(
  initialState: MatchState,
  cutIndex?: number
): MatchState {
  let state = initialState;

  if (state.phase === "deck_cut" && state.deckCut) {
    const idx = cutIndex ?? Math.max(1, Math.floor(state.deckCut.deckSize / 2));
    const res = applyIntent(state, {
      type: "cut_deck",
      playerId: state.deckCut.cutterPlayerId,
      cutIndex: idx
    });
    if (!res.ok) {
      throw new Error(`Failed deck_cut: ${res.code} ${res.message}`);
    }
    state = res.state;
  }

  if (state.phase === "hand_arrange") {
    for (const p of state.players) {
      if (state.phase !== "hand_arrange") break;
      const res = applyIntent(state, { type: "ready_hand", playerId: p.playerId });
      if (!res.ok) {
        throw new Error(`Failed ready_hand: ${res.code} ${res.message}`);
      }
      state = res.state;
    }
  }

  return state;
}

export function advanceMurlanHandArrange(initialState: MatchState): MatchState {
  let state = initialState;
  if (state.phase === "hand_arrange") {
    for (const p of state.players) {
      if (state.phase !== "hand_arrange") break;
      const res = applyIntent(state, { type: "ready_hand", playerId: p.playerId });
      if (!res.ok) {
        throw new Error(`Failed ready_hand: ${res.code} ${res.message}`);
      }
      state = res.state;
    }
  }
  return state;
}

export function advanceMurlanRoundSummary(initialState: MatchState): MatchState {
  let state = initialState;
  if (state.phase === "round_summary") {
    for (const p of state.players) {
      if (state.phase !== "round_summary") break;
      const res = applyIntent(state, {
        type: "continue_round",
        playerId: p.playerId
      });
      if (!res.ok) {
        throw new Error(`Failed continue_round: ${res.code} ${res.message}`);
      }
      state = res.state;
    }
  }
  return state;
}
