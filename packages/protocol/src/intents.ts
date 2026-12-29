import { z } from "zod";

export const ClientGameIntentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("play_cards"),
    cardIds: z.array(z.string().min(1).max(128)).min(1).max(30),
    declaredSuit: z.string().min(1).max(32).optional(),
    declaredColor: z.string().min(1).max(32).optional(),
    slamIntensity: z.number().min(0).max(1).optional()
  }),
  z.object({
    type: z.literal("cut_deck"),
    cutIndex: z.number().int().min(1).max(500)
  }),
  z.object({
    type: z.literal("ready_hand")
  }),
  z.object({
    type: z.literal("continue_round")
  }),
  z.object({
    type: z.literal("pass")
  }),
  z.object({
    type: z.literal("draw_card")
  }),
  z.object({
    type: z.literal("exchange_cards"),
    cardIds: z.array(z.string().min(1).max(128)).min(1).max(30)
  }),
  z.object({
    type: z.literal("place_bet"),
    amount: z.number().int().min(1).max(10_000_000)
  }),
  z.object({
    type: z.literal("blackjack_action"),
    action: z.enum(["hit", "stand", "double_down", "split"])
  }),
  z.object({
    type: z.literal("poker_action"),
    action: z.enum(["fold", "check", "call", "bet", "raise", "all_in"]),
    amount: z.number().int().min(1).max(10_000_000).optional()
  }),
  z.object({
    type: z.literal("next_hand")
  }),
  z.object({
    type: z.literal("buy_in"),
    amount: z.number().int().min(1).max(10_000_000)
  }),
  z.object({
    type: z.literal("rebuy"),
    amount: z.number().int().min(1).max(10_000_000).optional()
  }),
  z.object({
    type: z.literal("cash_out")
  }),
  z.object({
    type: z.literal("end_session")
  })
]);

export type ClientGameIntent = z.infer<typeof ClientGameIntentSchema>;
