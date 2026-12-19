import { z } from "zod";

export const ClientGameIntentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("play_cards"),
    cardIds: z.array(z.string().min(1)).min(1),
    declaredSuit: z.string().min(1).optional(),
    declaredColor: z.string().min(1).optional()
  }),
  z.object({
    type: z.literal("pass")
  }),
  z.object({
    type: z.literal("draw_card")
  }),
  z.object({
    type: z.literal("exchange_cards"),
    cardIds: z.array(z.string().min(1)).min(1)
  }),
  z.object({
    type: z.literal("place_bet"),
    amount: z.number().int().min(1)
  }),
  z.object({
    type: z.literal("blackjack_action"),
    action: z.enum(["hit", "stand", "double_down", "split"])
  }),
  z.object({
    type: z.literal("poker_action"),
    action: z.enum(["fold", "check", "call", "bet", "raise", "all_in"]),
    amount: z.number().int().min(1).optional()
  }),
  z.object({
    type: z.literal("next_hand")
  })
]);

export type ClientGameIntent = z.infer<typeof ClientGameIntentSchema>;
