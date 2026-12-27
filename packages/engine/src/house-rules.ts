import {
  GameDefinitionSchema,
  type GameDefinition,
  type HouseRuleDefinition,
  type HouseRuleValue
} from "./schema.js";

function validateOverrideValue(
  rule: HouseRuleDefinition,
  value: HouseRuleValue
): void {
  if (rule.controlType === "boolean" && typeof value !== "boolean") {
    throw new Error(
      `House rule '${rule.id}' expects a boolean value, received ${typeof value}`
    );
  }
  if (rule.controlType === "number") {
    if (typeof value !== "number" || Number.isNaN(value)) {
      throw new Error(
        `House rule '${rule.id}' expects a number value, received ${typeof value}`
      );
    }
    if (rule.min !== undefined && value < rule.min) {
      throw new Error(
        `House rule '${rule.id}' value ${value} is below minimum ${rule.min}`
      );
    }
    if (rule.max !== undefined && value > rule.max) {
      throw new Error(
        `House rule '${rule.id}' value ${value} exceeds maximum ${rule.max}`
      );
    }
  }
  if (rule.controlType === "select" && rule.options) {
    const allowed = rule.options.some((opt) => opt.value === value);
    if (!allowed) {
      throw new Error(
        `House rule '${rule.id}' received unsupported option value '${String(value)}'`
      );
    }
  }
}

const FORBIDDEN_PATH_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);
const ALLOWED_ROOT_SEGMENTS = new Set([
  "meta",
  "deck",
  "zones",
  "deal",
  "turnOrder",
  "playRules",
  "roundRules",
  "teamRules"
]);

function setByDotPath(
  target: Record<string, unknown>,
  dotPath: string,
  value: unknown
): void {
  const segments = dotPath.split(".");
  if (segments.length === 0 || segments.some((s) => s.length === 0)) {
    throw new Error(`Invalid empty patch path '${dotPath}'`);
  }

  for (const segment of segments) {
    if (FORBIDDEN_PATH_SEGMENTS.has(segment)) {
      throw new Error(
        `House rule patch path '${dotPath}' contains forbidden segment '${segment}'`
      );
    }
  }

  if (!ALLOWED_ROOT_SEGMENTS.has(segments[0]!)) {
    throw new Error(
      `House rule patch path '${dotPath}' root '${segments[0]!}' is not allowed`
    );
  }

  let cursor: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const key = segments[i]!;
    if (!Object.hasOwn(cursor, key)) {
      throw new Error(
        `House rule patch path '${dotPath}' cannot traverse missing key '${key}'`
      );
    }
    const next = cursor[key];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      throw new Error(
        `House rule patch path '${dotPath}' cannot traverse '${key}'`
      );
    }
    cursor = next as Record<string, unknown>;
  }

  const finalKey = segments[segments.length - 1]!;
  if (FORBIDDEN_PATH_SEGMENTS.has(finalKey)) {
    throw new Error(
      `House rule patch path '${dotPath}' contains forbidden segment '${finalKey}'`
    );
  }
  cursor[finalKey] = value;
}

export function isHouseRuleVisible(
  rule: HouseRuleDefinition,
  appliedValues: Readonly<Record<string, HouseRuleValue>>
): boolean {
  if (!rule.visibleWhen) return true;
  const actual = appliedValues[rule.visibleWhen.ruleId];
  if (actual === undefined) return false;
  if (Array.isArray(rule.visibleWhen.equals)) {
    return rule.visibleWhen.equals.includes(actual);
  }
  return actual === rule.visibleWhen.equals;
}

export function applyHouseRules(
  baseDefinition: GameDefinition,
  overrides: Record<string, HouseRuleValue> = {}
): { definition: GameDefinition; applied: Record<string, HouseRuleValue> } {
  const ruleMap = new Map<string, HouseRuleDefinition>();
  for (const rule of baseDefinition.houseRules) {
    ruleMap.set(rule.id, rule);
  }

  for (const key of Object.keys(overrides)) {
    if (!ruleMap.has(key)) {
      throw new Error(
        `Unknown house rule '${key}' for preset '${baseDefinition.meta.id}'`
      );
    }
  }

  const cloned = GameDefinitionSchema.parse(structuredClone(baseDefinition));
  const applied: Record<string, HouseRuleValue> = {};

  for (const rule of baseDefinition.houseRules) {
    const resolvedValue = overrides[rule.id] ?? rule.defaultValue;
    validateOverrideValue(rule, resolvedValue);
    applied[rule.id] = resolvedValue;
  }

  for (const rule of baseDefinition.houseRules) {
    if (!isHouseRuleVisible(rule, applied)) {
      continue;
    }

    const resolvedValue = applied[rule.id]!;
    if (rule.applyWhen !== undefined && resolvedValue !== rule.applyWhen) {
      continue;
    }

    for (const patch of rule.patches) {
      if (patch.whenValue !== undefined && resolvedValue !== patch.whenValue) {
        continue;
      }

      switch (patch.op) {
        case "set": {
          const finalValue =
            patch.value === "$value" ? resolvedValue : patch.value;
          setByDotPath(
            cloned as unknown as Record<string, unknown>,
            patch.path,
            finalValue
          );
          break;
        }
        case "set_combo_tier": {
          if (cloned.playRules.mode !== "climb_combo") {
            throw new Error(
              `Cannot apply 'set_combo_tier' to playRules mode '${cloned.playRules.mode}'`
            );
          }
          for (const combo of cloned.playRules.combos) {
            if (combo.kind === patch.comboKind) {
              combo.overrideTier = patch.overrideTier;
            }
          }
          break;
        }
        case "set_combo_min_length": {
          if (cloned.playRules.mode !== "climb_combo") {
            throw new Error(
              `Cannot apply 'set_combo_min_length' to playRules mode '${cloned.playRules.mode}'`
            );
          }
          const resolvedLength =
            patch.minLength === "$value" ? resolvedValue : patch.minLength;
          if (typeof resolvedLength !== "number") {
            throw new Error(
              `House rule '${rule.id}' expected numeric minLength, got '${String(resolvedLength)}'`
            );
          }
          for (const combo of cloned.playRules.combos) {
            if (combo.kind === patch.comboKind) {
              combo.minLength = resolvedLength;
            }
          }
          break;
        }
        case "exclude_cards_by_tag": {
          cloned.deck.cards = cloned.deck.cards.filter(
            (card) => !card.tags.includes(patch.tag)
          );
          break;
        }
        case "strip_effects_by_tag": {
          for (const card of cloned.deck.cards) {
            if (card.tags.includes(patch.tag)) {
              card.effects = patch.effectType
                ? card.effects.filter((eff) => eff.type !== patch.effectType)
                : [];
            }
          }
          break;
        }
      }
    }
  }

  const validated = GameDefinitionSchema.parse(cloned);
  return { definition: validated, applied };
}
