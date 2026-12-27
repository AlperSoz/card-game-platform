import type { CardEffect, CardTemplate, GameDefinition } from "@talo/engine";
import { Copy, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  cardTemplateToPreviewInstance,
  countTotalDeckCards,
  createBlankCardTemplate,
  generateColorRushCards,
  generateMinimalStarterCards,
  generateStandard52Cards,
  generateStandard54Cards
} from "../../lib/builder-utils.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface DeckDesignerTabProps {
  draft: GameDefinition;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

const STANDARD_SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;
const STANDARD_COLORS = [
  "black",
  "red",
  "blue",
  "green",
  "gold",
  "purple",
  "orange",
  "teal",
  "pink"
] as const;

export function DeckDesignerTab({ draft, onChange }: DeckDesignerTabProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [newTagInput, setNewTagInput] = useState("");
  const [bulkRank, setBulkRank] = useState("");
  const [bulkEffect, setBulkEffect] = useState<CardEffect["type"]>("clear_pile");

  const uniqueRanks = useMemo(() => {
    const ranks = new Set<string>();
    for (const c of draft.deck.cards) ranks.add(c.rank);
    return Array.from(ranks);
  }, [draft.deck.cards]);

  useEffect(() => {
    if (!bulkRank && uniqueRanks[0]) {
      setBulkRank(uniqueRanks[0]);
    }
  }, [bulkRank, uniqueRanks]);

  const makeDefaultEffect = (type: CardEffect["type"]): CardEffect => {
    switch (type) {
      case "wild":
        return { type: "wild" };
      case "clear_pile":
        return { type: "clear_pile" };
      case "burn_on_four_of_rank":
        return { type: "burn_on_four_of_rank" };
      case "choose_suit":
        return { type: "choose_suit", target: "suit" };
      case "skip_next":
        return { type: "skip_next", count: 1 };
      case "reverse_direction":
        return { type: "reverse_direction", actsAsSkipInTwoPlayer: true };
      case "force_draw":
        return { type: "force_draw", count: 2, stackable: true };
    }
  };

  const applyBulkEffect = (action: "add" | "remove") => {
    if (!bulkRank) return;
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards: prev.deck.cards.map((card) => {
          if (card.rank !== bulkRank) return card;
          if (action === "remove") {
            return {
              ...card,
              effects: card.effects.filter((e) => e.type !== bulkEffect)
            };
          }
          if (card.effects.some((e) => e.type === bulkEffect)) return card;
          return {
            ...card,
            effects: [...card.effects, makeDefaultEffect(bulkEffect)]
          };
        })
      }
    }));
  };

  const bulkMatchCount = useMemo(
    () => draft.deck.cards.filter((c) => c.rank === bulkRank).length,
    [draft.deck.cards, bulkRank]
  );

  useEffect(() => {
    if (selectedIndex >= draft.deck.cards.length) {
      setSelectedIndex(Math.max(0, draft.deck.cards.length - 1));
    }
  }, [draft.deck.cards.length, selectedIndex]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return draft.deck.cards
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => {
        if (!q) return true;
        return (
          card.name.toLowerCase().includes(q) ||
          card.rank.toLowerCase().includes(q) ||
          card.id.toLowerCase().includes(q) ||
          (card.suit?.toLowerCase().includes(q) ?? false) ||
          (card.color?.toLowerCase().includes(q) ?? false) ||
          card.tags.some((t) => t.toLowerCase().includes(q))
        );
      });
  }, [draft.deck.cards, searchQuery]);

  const selectedCard = draft.deck.cards[selectedIndex] ?? null;
  const perDeckCount = draft.deck.cards.reduce((s, c) => s + c.count, 0);
  const totalDeckCards = countTotalDeckCards(draft);

  const updateSelectedCard = (
    updater: (card: CardTemplate) => CardTemplate
  ) => {
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards: prev.deck.cards.map((c, idx) =>
          idx === selectedIndex ? updater(c) : c
        )
      }
    }));
  };

  const handleAddCard = () => {
    const existingIds = new Set(draft.deck.cards.map((c) => c.id));
    const blank = createBlankCardTemplate(existingIds);
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards: [...prev.deck.cards, blank]
      }
    }));
    setSelectedIndex(draft.deck.cards.length);
  };

  const handleDuplicateCard = (index: number) => {
    const source = draft.deck.cards[index];
    if (!source) return;
    const existingIds = new Set(draft.deck.cards.map((c) => c.id));
    let suffix = 2;
    while (existingIds.has(`${source.id}_${suffix}`)) {
      suffix += 1;
    }
    const copy: CardTemplate = {
      ...structuredClone(source),
      id: `${source.id}_${suffix}`,
      name: `${source.name} (${suffix})`
    };
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards: [
          ...prev.deck.cards.slice(0, index + 1),
          copy,
          ...prev.deck.cards.slice(index + 1)
        ]
      }
    }));
    setSelectedIndex(index + 1);
  };

  const handleDeleteCard = (index: number) => {
    if (draft.deck.cards.length <= 1) return;
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards: prev.deck.cards.filter((_, idx) => idx !== index)
      }
    }));
    if (selectedIndex >= index && selectedIndex > 0) {
      setSelectedIndex(selectedIndex - 1);
    }
  };

  const applyGenerator = (cards: CardTemplate[]) => {
    onChange((prev) => ({
      ...prev,
      deck: {
        ...prev.deck,
        cards
      }
    }));
    setSelectedIndex(0);
  };

  const hasEffect = (type: CardEffect["type"]): boolean =>
    selectedCard?.effects.some((e) => e.type === type) ?? false;

  const toggleEffect = (
    type: CardEffect["type"],
    defaultEffect: CardEffect
  ) => {
    updateSelectedCard((card) => {
      const exists = card.effects.some((e) => e.type === type);
      return {
        ...card,
        effects: exists
          ? card.effects.filter((e) => e.type !== type)
          : [...card.effects, defaultEffect]
      };
    });
  };

  const updateEffect = <T extends CardEffect["type"]>(
    type: T,
    updater: (effect: Extract<CardEffect, { type: T }>) => Extract<CardEffect, { type: T }>
  ) => {
    updateSelectedCard((card) => ({
      ...card,
      effects: card.effects.map((e) =>
        e.type === type
          ? updater(e as Extract<CardEffect, { type: T }>)
          : e
      )
    }));
  };

  const addTag = () => {
    const trimmed = newTagInput.trim();
    if (!trimmed || !selectedCard) return;
    if (selectedCard.tags.includes(trimmed)) {
      setNewTagInput("");
      return;
    }
    updateSelectedCard((card) => ({
      ...card,
      tags: [...card.tags, trimmed]
    }));
    setNewTagInput("");
  };

  return (
    <div className="space-y-5">
      {/* Deck Generators & Deck Count */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label
              htmlFor="builder-decks-count"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Decks Count
            </label>
            <select
              id="builder-decks-count"
              value={draft.deck.decksCount}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  deck: { ...prev.deck, decksCount: Number(e.target.value) }
                }))
              }
              className="mt-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "Deck" : "Decks"}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {draft.deck.cards.length}
            </span>{" "}
            templates ·{" "}
            <span className="font-semibold text-[var(--text-primary)]">
              {perDeckCount}
            </span>{" "}
            per deck ·{" "}
            <span className="font-semibold text-[var(--accent-primary)]">
              {totalDeckCards} total cards
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Quick Generators:
          </span>
          <button
            type="button"
            onClick={() => applyGenerator(generateStandard54Cards())}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
          >
            Standard 54
          </button>
          <button
            type="button"
            onClick={() => applyGenerator(generateStandard52Cards())}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
          >
            Standard 52
          </button>
          <button
            type="button"
            onClick={() => applyGenerator(generateColorRushCards())}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
          >
            Color Rush
          </button>
          <button
            type="button"
            onClick={() => applyGenerator(generateMinimalStarterCards())}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
          >
            Minimal 20
          </button>
        </div>
      </div>

      {/* Bulk Edit by Rank Utility */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span className="font-semibold text-[var(--text-primary)]">
            Bulk Edit by Rank:
          </span>
          <select
            aria-label="Bulk edit rank"
            value={bulkRank}
            onChange={(e) => setBulkRank(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
          >
            {uniqueRanks.map((rank) => (
              <option key={rank} value={rank}>
                Rank {rank}
              </option>
            ))}
          </select>
          <select
            aria-label="Bulk edit effect"
            value={bulkEffect}
            onChange={(e) => setBulkEffect(e.target.value as CardEffect["type"])}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="clear_pile">Clear Pile</option>
            <option value="burn_on_four_of_rank">Burn on 4 of Rank</option>
            <option value="wild">Wild</option>
            <option value="choose_suit">Choose Suit / Color</option>
            <option value="skip_next">Skip Next</option>
            <option value="reverse_direction">Reverse Direction</option>
            <option value="force_draw">Force Draw (+2)</option>
          </select>
          <span className="text-[var(--text-muted)]">
            ({bulkMatchCount} card{bulkMatchCount === 1 ? "" : "s"})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={bulkMatchCount === 0}
            onClick={() => applyBulkEffect("add")}
            className="rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-3 py-1.5 font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20 disabled:opacity-40"
          >
            Add to All
          </button>
          <button
            type="button"
            disabled={bulkMatchCount === 0}
            onClick={() => applyBulkEffect("remove")}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-medium text-[var(--text-muted)] hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)] disabled:opacity-40"
          >
            Remove from All
          </button>
        </div>
      </div>

      {/* Split Card List + Card Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Card List */}
        <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter cards..."
                aria-label="Filter deck cards"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleAddCard}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Card</span>
            </button>
          </div>

          <ul className="mt-3 max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
            {filteredEntries.map(({ card, index }) => {
              const active = index === selectedIndex;
              return (
                <li
                  key={`${card.id}-${index}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                      : "border-[var(--border-subtle)]/70 bg-[var(--bg-elevated)]/50 hover:border-[var(--accent-primary)]/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedIndex(index)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs font-bold text-[var(--text-primary)]">
                      {card.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {card.name}
                      </p>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        val {card.rankValue} · ×{card.count}
                        {card.effects.length > 0
                          ? ` · ${card.effects.length} effect${card.effects.length === 1 ? "" : "s"}`
                          : ""}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicateCard(index)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                      aria-label={`Duplicate ${card.name}`}
                      title="Duplicate card"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={draft.deck.cards.length <= 1}
                      onClick={() => handleDeleteCard(index)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-danger)]/15 hover:text-[var(--status-danger)] disabled:opacity-30"
                      aria-label={`Delete ${card.name}`}
                      title="Delete card"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Selected Card Inspector */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
          {!selectedCard ? (
            <p className="text-sm text-[var(--text-muted)]">
              Select a card template to inspect and edit.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                <div className="table-felt-preview flex flex-col items-center gap-2 rounded-2xl p-4">
                  <PlayingCard
                    card={cardTemplateToPreviewInstance(selectedCard)}
                    size="lg"
                  />
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-primary)]/80">
                    Live Preview
                  </span>
                </div>

                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="card-name-input"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Card Name
                    </label>
                    <input
                      id="card-name-input"
                      type="text"
                      value={selectedCard.name}
                      onChange={(e) =>
                        updateSelectedCard((c) => ({ ...c, name: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-id-input"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Template ID
                    </label>
                    <input
                      id="card-id-input"
                      type="text"
                      value={selectedCard.id}
                      onChange={(e) =>
                        updateSelectedCard((c) => ({ ...c, id: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-count-input"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Copies Per Deck
                    </label>
                    <input
                      id="card-count-input"
                      type="number"
                      min={1}
                      max={20}
                      value={selectedCard.count}
                      onChange={(e) =>
                        updateSelectedCard((c) => ({
                          ...c,
                          count: Math.max(1, Math.trunc(Number(e.target.value)) || 1)
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-rank-input"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Rank Token
                    </label>
                    <input
                      id="card-rank-input"
                      type="text"
                      value={selectedCard.rank}
                      onChange={(e) =>
                        updateSelectedCard((c) => ({ ...c, rank: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-rank-value-input"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Rank Power (Integer)
                    </label>
                    <input
                      id="card-rank-value-input"
                      type="number"
                      value={selectedCard.rankValue}
                      onChange={(e) =>
                        updateSelectedCard((c) => ({
                          ...c,
                          rankValue: Math.trunc(Number(e.target.value)) || 0
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-suit-select"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Suit
                    </label>
                    <select
                      id="card-suit-select"
                      value={selectedCard.suit ?? "__none__"}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSelectedCard((c) => ({
                          ...c,
                          suit: val === "__none__" ? null : val
                        }));
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      <option value="__none__">None (Suitless)</option>
                      {STANDARD_SUITS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      {selectedCard.suit &&
                        !(STANDARD_SUITS as readonly string[]).includes(
                          selectedCard.suit
                        ) && (
                          <option value={selectedCard.suit}>
                            {selectedCard.suit} (Custom)
                          </option>
                        )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="card-color-select"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Color
                    </label>
                    <select
                      id="card-color-select"
                      value={selectedCard.color ?? "__none__"}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSelectedCard((c) => ({
                          ...c,
                          color: val === "__none__" ? null : val
                        }));
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      <option value="__none__">None (Neutral)</option>
                      {STANDARD_COLORS.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="card-art-icon-select"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Action Art Icon
                    </label>
                    <select
                      id="card-art-icon-select"
                      value={selectedCard.artIcon ?? "auto"}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSelectedCard((c) => {
                          if (val === "auto") {
                            const { artIcon: _drop, ...rest } = c;
                            return rest;
                          }
                          return {
                            ...c,
                            artIcon: val as NonNullable<typeof c.artIcon>
                          };
                        });
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      <option value="auto">Auto (from effects)</option>
                      <option value="skip">Skip (Prohibition)</option>
                      <option value="reverse">Reverse (Arrows)</option>
                      <option value="draw_two">Draw +2 (Fanned)</option>
                      <option value="draw_four">Draw +4 (Fanned)</option>
                      <option value="wild_prism">Wild Prism</option>
                      <option value="wild_draw_four">Wild +4 (Rainbow)</option>
                      <option value="clear_flame">Clear Flame</option>
                      <option value="burn_quad">Burn Bolt</option>
                      <option value="star">Star Crest</option>
                      <option value="shield">Shield Crest</option>
                      <option value="crown">Crown Crest</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Tags */}
              <div className="border-t border-[var(--border-subtle)] pt-4">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Card Tags (used by House Rules like exclude_cards_by_tag)
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {selectedCard.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedCard((c) => ({
                            ...c,
                            tags: c.tags.filter((t) => t !== tag)
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                        aria-label={`Remove tag ${tag}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addTag();
                        }
                      }}
                      placeholder="Add tag..."
                      aria-label="New card tag"
                      className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addTag}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Card Effects */}
              <div className="border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Declarative Card Effects
                  </span>
                </div>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {/* Wild */}
                  <label className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={hasEffect("wild")}
                      onChange={() => toggleEffect("wild", { type: "wild" })}
                      className="accent-[var(--accent-primary)]"
                    />
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        Wild
                      </span>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Matches any top card in Match Top mode
                      </p>
                    </div>
                  </label>

                  {/* Clear Pile */}
                  <label className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={hasEffect("clear_pile")}
                      onChange={() =>
                        toggleEffect("clear_pile", { type: "clear_pile" })
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        Clear Pile
                      </span>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Clears play pile & keeps lead
                      </p>
                    </div>
                  </label>

                  {/* Burn on 4 */}
                  <label className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={hasEffect("burn_on_four_of_rank")}
                      onChange={() =>
                        toggleEffect("burn_on_four_of_rank", {
                          type: "burn_on_four_of_rank"
                        })
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        Burn on 4 of Rank
                      </span>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Clears pile when 4 matching ranks stack
                      </p>
                    </div>
                  </label>

                  {/* Choose Suit/Color */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={hasEffect("choose_suit")}
                        onChange={() =>
                          toggleEffect("choose_suit", {
                            type: "choose_suit",
                            target: "color"
                          })
                        }
                        className="accent-[var(--accent-primary)]"
                      />
                      <span className="font-semibold text-[var(--text-primary)]">
                        Choose Suit / Color
                      </span>
                    </label>
                    {(() => {
                      const eff = selectedCard.effects.find(
                        (e) => e.type === "choose_suit"
                      );
                      if (!eff || eff.type !== "choose_suit") return null;
                      return (
                        <select
                          aria-label="Choose suit target"
                          value={eff.target}
                          onChange={(e) =>
                            updateEffect("choose_suit", (prev) => ({
                              ...prev,
                              target: e.target.value as "suit" | "color"
                            }))
                          }
                          className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                        >
                          <option value="color">Declare Color</option>
                          <option value="suit">Declare Suit</option>
                        </select>
                      );
                    })()}
                  </div>

                  {/* Skip Next */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={hasEffect("skip_next")}
                        onChange={() =>
                          toggleEffect("skip_next", {
                            type: "skip_next",
                            count: 1
                          })
                        }
                        className="accent-[var(--accent-primary)]"
                      />
                      <span className="font-semibold text-[var(--text-primary)]">
                        Skip Next Player(s)
                      </span>
                    </label>
                    {(() => {
                      const eff = selectedCard.effects.find(
                        (e) => e.type === "skip_next"
                      );
                      if (!eff || eff.type !== "skip_next") return null;
                      return (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Skip count:
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={eff.count}
                            onChange={(e) =>
                              updateEffect("skip_next", (prev) => ({
                                ...prev,
                                count: Math.max(
                                  1,
                                  Math.trunc(Number(e.target.value)) || 1
                                )
                              }))
                            }
                            className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                      );
                    })()}
                  </div>

                  {/* Reverse Direction */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={hasEffect("reverse_direction")}
                        onChange={() =>
                          toggleEffect("reverse_direction", {
                            type: "reverse_direction",
                            actsAsSkipInTwoPlayer: true
                          })
                        }
                        className="accent-[var(--accent-primary)]"
                      />
                      <span className="font-semibold text-[var(--text-primary)]">
                        Reverse Turn Direction
                      </span>
                    </label>
                    {(() => {
                      const eff = selectedCard.effects.find(
                        (e) => e.type === "reverse_direction"
                      );
                      if (!eff || eff.type !== "reverse_direction") return null;
                      return (
                        <label className="mt-2 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <input
                            type="checkbox"
                            checked={eff.actsAsSkipInTwoPlayer}
                            onChange={(e) =>
                              updateEffect("reverse_direction", (prev) => ({
                                ...prev,
                                actsAsSkipInTwoPlayer: e.target.checked
                              }))
                            }
                            className="accent-[var(--accent-primary)]"
                          />
                          <span>Acts as skip in 2-player games</span>
                        </label>
                      );
                    })()}
                  </div>

                  {/* Force Draw */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs sm:col-span-2">
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={hasEffect("force_draw")}
                        onChange={() =>
                          toggleEffect("force_draw", {
                            type: "force_draw",
                            count: 2,
                            stackable: true
                          })
                        }
                        className="accent-[var(--accent-primary)]"
                      />
                      <span className="font-semibold text-[var(--text-primary)]">
                        Force Draw Penalty
                      </span>
                    </label>
                    {(() => {
                      const eff = selectedCard.effects.find(
                        (e) => e.type === "force_draw"
                      );
                      if (!eff || eff.type !== "force_draw") return null;
                      return (
                        <div className="mt-2 flex flex-wrap items-center gap-4">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[var(--text-muted)]">
                              Draw cards:
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={eff.count}
                              onChange={(e) =>
                                updateEffect("force_draw", (prev) => ({
                                  ...prev,
                                  count: Math.max(
                                    1,
                                    Math.trunc(Number(e.target.value)) || 1
                                  )
                                }))
                              }
                              className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <input
                              type="checkbox"
                              checked={eff.stackable}
                              onChange={(e) =>
                                updateEffect("force_draw", (prev) => ({
                                  ...prev,
                                  stackable: e.target.checked
                                }))
                              }
                              className="accent-[var(--accent-primary)]"
                            />
                            <span>Stackable onto next player</span>
                          </label>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
