import { COLOR_RUSH_PRESET, MURLAN_PRESET } from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  cloneGameDefinition,
  countTotalDeckCards,
  createScratchGameDefinition,
  diagnoseGameDefinition,
  ensureUniquePresetId,
  generateColorRushCards,
  generateMinimalStarterCards,
  generateStandard52Cards,
  generateStandard54Cards,
  parseGameDefinitionJson,
  serializeGameDefinition,
  slugifyPresetId
} from "../src/lib/builder-utils.js";

describe("builder-utils", () => {
  it("slugifies names and avoids collisions with built-in and existing IDs", () => {
    expect(slugifyPresetId("Turbo Murlan! v2")).toBe("turbo_murlan_v2");
    expect(slugifyPresetId("   ")).toBe("custom_game");

    const existing = new Set(["turbo_murlan", "turbo_murlan_2"]);
    expect(ensureUniquePresetId("murlan", existing)).toBe("murlan_2");
    expect(ensureUniquePresetId("turbo_murlan", existing)).toBe(
      "turbo_murlan_3"
    );
  });

  it("generates accurate deck templates and counts", () => {
    const d54 = generateStandard54Cards();
    const d52 = generateStandard52Cards();
    const dColor = generateColorRushCards();
    const dMin = generateMinimalStarterCards();

    expect(d54).toHaveLength(54);
    expect(d52).toHaveLength(52);
    expect(dColor.reduce((s, c) => s + c.count, 0)).toBe(108);
    expect(dMin).toHaveLength(20);
  });

  it("creates valid scratch and cloned definitions", () => {
    const scratch = createScratchGameDefinition(new Set());
    const scratchDiag = diagnoseGameDefinition(scratch, {
      mode: "create",
      existingIds: new Set()
    });
    expect(scratchDiag.isValid).toBe(true);
    expect(scratchDiag.errors).toHaveLength(0);
    expect(countTotalDeckCards(scratch)).toBe(52);

    const cloned = cloneGameDefinition(
      MURLAN_PRESET,
      new Set(["murlan_remix"])
    );
    expect(cloned.meta.name).toBe("Murlan Remix");
    expect(cloned.meta.id).toBe("murlan_remix_2");
    const clonedDiag = diagnoseGameDefinition(cloned, {
      mode: "create",
      existingIds: new Set(["murlan_remix"])
    });
    expect(clonedDiag.isValid).toBe(true);
  });

  it("detects schema errors, broken house rule patches, and fixed-deal capacity errors", () => {
    const broken = structuredClone(COLOR_RUSH_PRESET);
    broken.meta.id = "custom_broken";
    broken.houseRules = [
      {
        id: "bad_combo_patch",
        label: "Bad Combo Patch",
        description: "Targets climb_combo on a match_top game",
        controlType: "boolean",
        defaultValue: true,
        patches: [
          {
            op: "set_combo_tier",
            comboKind: "four_of_a_kind",
            overrideTier: 0
          }
        ]
      }
    ];
    broken.deal = {
      mode: "fixed_count",
      cardsPerPlayer: 80,
      flipInitialPlayCard: true
    };

    const diag = diagnoseGameDefinition(broken, {
      mode: "create",
      existingIds: new Set()
    });
    expect(diag.isValid).toBe(false);
    expect(diag.errors.some((e) => e.tab === "house_rules")).toBe(true);
    expect(
      diag.errors.some(
        (e) => e.tab === "zones" && e.path === "deal.cardsPerPlayer"
      )
    ).toBe(true);
  });

  it("serializes and validates JSON import payloads", () => {
    const json = serializeGameDefinition(MURLAN_PRESET);
    const parsed = parseGameDefinitionJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.definition.meta.id).toBe("murlan");
    }

    const badJson = parseGameDefinitionJson("{ not valid json");
    expect(badJson.ok).toBe(false);

    const invalidSchema = parseGameDefinitionJson(JSON.stringify({ meta: {} }));
    expect(invalidSchema.ok).toBe(false);
  });
});
