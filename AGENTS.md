# AGENTS.md — Platform Governance & Milestone Handbook

## Brand Identity & Visual Design System
- **Platform Name:** `Talo` *(working placeholder — centralize brand strings in a single UI config when `apps/web` is added so renaming is a one-file change)*.
- **Theme Direction:** **Matte Charcoal & Warm Gold (dark-first)** with warm ivory card faces.
- **Design Tokens:**
  - `--bg-canvas`: `#0E0F12` (app background)
  - `--bg-surface`: `#17191F` (panels, cards, lobby drawers)
  - `--bg-elevated`: `#20232C` (table felt surface, modals, hover states)
  - `--border-subtle`: `#2B2F3B`
  - `--accent-primary`: `#E5B869` (brushed warm gold CTAs, active turn ring, host crown)
  - `--accent-hover`: `#F0C97E`
  - `--card-face`: `#FAF8F4` (warm ivory playing card background)
  - `--suit-crimson`: `#D64550` (hearts, diamonds, red joker)
  - `--suit-ink`: `#1B1E26` (spades, clubs, black joker)
  - `--text-primary`: `#F4F5F7`
  - `--text-muted`: `#9BA1AE`
  - `--status-success`: `#34D399`
  - `--status-danger`: `#EF4444`

## Hard Architectural Constraints
1. **Server-Authoritative Game State:** Clients send intents only (`play_cards`, `pass`, `draw_card`, `exchange_cards`). The server validates all moves via `validateIntent` / `applyIntent` and distributes per-player filtered state via `filterStateForPlayer` so opponents' hands and `drawPile` card identities are never leaked.
2. **100% Data-Driven Engine (Zero Forks):** Murlan, its house-rule overrides, and all user-created custom games MUST run on `GameDefinitionSchema` (`packages/engine/src/schema.ts`). Never add per-game `if (presetId === ...)` branches inside engine core modules (`reducer.ts`, `combos.ts`, `effects.ts`, `visibility.ts`, `house-rules.ts`).
3. **Strict Layer Separation:** `packages/engine` must remain pure TypeScript with zero DOM, React, or network/transport imports (runtime dep: `zod` only).
4. **Ranked-Ready Output (No Ranked Yet):** Do NOT build matchmaking/MMR yet. Always emit the validated `MatchResult` object on match end.
5. **Detailed Schema Reference:** Load `.agents/rules/game-schema.md` (`trigger: model_decision`) whenever modifying `packages/engine`, presets, or the Custom Game Builder.

## Tech Stack & Monorepo Layout
- **Package Manager / Runtime:** `pnpm` workspaces (`pnpm@12.16.1`), Node `v26.13.0`, strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `NodeNext` ESM with `.js` relative imports).
  - **Windows PowerShell Note:** Local execution policy blocks `pnpm.ps1`; always run `pnpm.cmd` in PowerShell.
- **Monorepo Layout:**
  - `packages/engine` *(Phase 1 & Phase 5 — DONE)*: Pure TS declarative rule engine (`@talo/engine`), Zod schemas, Murlan & Color Rush presets, data-driven `chooseBotIntent` AI, Vitest suite.
  - `packages/protocol` *(Phase 2 & Phase 5 — DONE)*: Shared typed Socket.IO & REST Zod schemas (`@talo/protocol`), including bot seat & lobby bot commands.
  - `apps/server` *(Phase 2 & Phase 5 — DONE)*: Fastify + Socket.IO authoritative lobby/match server + `node:sqlite` storage behind `StorageRepository` (presets, match results, HMAC reconnect tokens, automated bot seat turn scheduler).
  - `apps/web` *(Phases 3–5 — DONE)*: React + Vite + Tailwind CSS + Motion + Zustand SPA (wrap-ready for Tauri / Capacitor) consuming `@talo/protocol`, including Game Studio, Custom Card Game Builder, AI Bot Lobby Controls, and "Playtest vs Bots".

## Murlan Default Ruleset & House Rules
- **Deck & Rank Order:** 54 cards (`3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 < Black Joker < Red Joker`), dealt evenly (`2–6` players). Black & Red Jokers cannot pair.
- **Opening Lead:** `3♠` holder leads Round 1 and must include `3♠` in their opening play.
- **Valid Combos:** Single, Pair, Triple, 4-of-a-Kind, and 5+ Straight (`A-2-3-4-5` low through `10-J-Q-K-A` high; `J-Q-K-A-2` invalid; no Jokers in straights).
- **Bombs (ON by default):** 4-of-a-Kind (`overrideTier: 1`) beats any normal (`tier 0`) play anytime; beaten only by a higher 4-of-a-Kind or a Straight Flush (`overrideTier: 2`, longer or higher-rank beats lower).
- **Flow & Rounds:** Locked-out pass until trick clears; 3 rounds default with King/Beggar card exchange between rounds (`previous_loser` leads Rounds 2+).
- **Lobby House Rules (`MURLAN_PRESET.houseRules`):** `rounds` (`1|3|5`), `cardExchangeEnabled`, `bombsEnabled`, `minStraightLength` (`3|5`), `includeJokers`, `forceThreeOfSpadesStart`, `lockoutOnPass`, `decksCount` (`1|2`).

## Milestone Status & Verified Commands
- **Phase 1 — Foundation & Declarative Game Engine: COMPLETE**
  - Verified commands:
    - `pnpm.cmd install` (run outside sandbox if network needed; `esbuild` approved in `pnpm-workspace.yaml`)
    - `pnpm.cmd typecheck` — passed (`tsc -p tsconfig.json --noEmit`)
    - `pnpm.cmd test` — passed (`6` test files, `25` tests passing in Vitest)
    - `pnpm.cmd build` — passed (`packages/engine/dist/` ESM + `.d.ts`)
- **Phase 2 — Authoritative Server, Lobbies & SQLite: COMPLETE**
  - Scope: `packages/protocol` + `apps/server` (Fastify REST + Socket.IO rooms, public/private invite codes, ready/host controls, dynamic `applyHouseRules` editing, guest identity + HMAC reconnect grace recovery, `node:sqlite` persistence behind `StorageRepository` for custom presets & `MatchResult`, Vitest integration suite).
  - Verified commands:
    - `pnpm.cmd install` — passed
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/` ESM + `.d.ts`)
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck`)
    - `pnpm.cmd test` — passed (`11` test files, `38` tests passing: `25` in `@talo/engine`, `5` in `@talo/protocol`, `8` in `@talo/server`)
- **Phase 3 — Web Client & Playable Murlan Table: COMPLETE**
  - Scope: `apps/web` (`@talo/web` — React + Vite + Tailwind v4 + Motion + Zustand SPA, centralized `BRAND` config, Matte Charcoal & Warm Gold design tokens, `sessionStorage` tab-scoped reconnect recovery, public/private lobby browser + `?invite=CODE` links, dynamic `houseRuleDefinitions` panel, data-driven oval felt table with arched card fan, Black/Red Jokers, `card_exchange` UI, wild color/suit picker, and `MatchResult` podium/rematch overlay).
  - Verified commands:
    - `pnpm.cmd install` — passed
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/`, `apps/web/dist/`)
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd test` — passed (`15` test files, `51` tests passing: `25` in `@talo/engine`, `5` in `@talo/protocol`, `8` in `@talo/server`, `13` in `@talo/web`)
  - Live E2E verification: Two-player browser session verified against `@talo/server` (`127.0.0.1:5173` → `127.0.0.1:3001`) covering guest entry, room creation, dynamic house-rule modification, `?invite=CODE` auto-join, ready/start, server-authoritative move rejection toast, valid `3♠` play/pass trick cycle, and mid-match reload reconnect recovery.
- **Phase 4 — Custom Card Game Builder & Sharing: COMPLETE**
  - Scope: `apps/web` + `apps/server` (`PresetLibraryView`, `PresetPreviewModal` with `?preset=CODE` & Share Code import, 7-tab `GameBuilderView` with auto-slugged IDs, deck generators & card effect inspector, `climb_combo`/`match_top` editors, between-rounds exchange & scoring, declarative House Rules designer with live `applyHouseRules` preview, live `GameDefinitionSchema` & playability diagnostics, raw JSON import/export, data-driven custom suit/color card rendering, and `RoomManager.startMatch` `MATCH_START_FAILED` error handling).
  - Verified commands:
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/`, `apps/web/dist/`)
    - `pnpm.cmd test` — passed (`18` test files, `60` tests passing: `25` in `@talo/engine`, `5` in `@talo/protocol`, `9` in `@talo/server`, `21` in `@talo/web`)
  - Live E2E verification: Two-player browser session verified against `@talo/server` (`127.0.0.1:5173` → `127.0.0.1:3001`) covering cloning `Murlan` in Game Studio, auto-slugging `studio_turbo_murlan`, adding a custom house rule with live patch validation, saving to SQLite (`shareCode` `6RZKQC2G`), loading via `?preset=6RZKQC2G` into Preset Preview, hosting a room, toggling the custom house rule in `HouseRulesPanel`, `?invite=CODE` auto-join, ready/start, and live turn sync on the oval felt table.
- **Phase 5 — AI Bot Seats & Game Studio "Playtest vs Bots": COMPLETE**
  - Scope: `packages/engine` + `packages/protocol` + `apps/server` + `apps/web` (100% data-driven `chooseBotIntent` supporting `casual`/`standard` across `climb_combo`, `match_top`, and `card_exchange` with `validateIntent` verification; `LobbyPlayer.isBot` / `botDifficulty`, `lobby:add_bot` / `lobby:remove_bot`, and `lobby:create` `botCount` schemas; server-authoritative `RoomManager` bot seat management, host-transfer exclusion, humanless-room cleanup, and configurable `BOT_TURN_DELAY_MS` turn scheduler; `CreateRoomModal` AI bot stepper, `RoomLobbyView` Add/Remove Bot controls, `OpponentSeat` `BOT` badge & thinking indicator, and one-click **Play vs Bots** / **Playtest vs Bots** CTAs across `PresetLibraryView`, `PresetPreviewModal`, and `GameBuilderView`).
  - Verified commands:
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/`, `apps/web/dist/`)
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd test` — passed (`21` test files, `68` tests passing: `29` in `@talo/engine`, `6` in `@talo/protocol`, `10` in `@talo/server`, `23` in `@talo/web`)
  - Live E2E verification: Single-player browser session verified against `@talo/server` (`127.0.0.1:5173` → `127.0.0.1:3001`) covering one-click **Play vs Bots** on Color Rush with automated `Bot Nova` response, cloning Murlan into `Bot Arena Murlan` and launching **Playtest vs Bots** directly from `GameBuilderView` (auto-saved `shareCode` `3JVSTRS8`), and creating a public room, adding/removing bots in `RoomLobbyView`, and starting a live match against `Bot Nova` with zero console or HTTP `>= 400` errors.
- **Phase 6 — UX Quick Wins & Dedicated Casino Section (Blackjack & Texas Hold'em): COMPLETE**
  - Scope:
    - **Track A (`apps/web` + `packages/engine` error formatting):** Fixed `CreateRoomModal` preset/bot reset bug (plus inline Casual/Standard bot difficulty selector, `Escape`, backdrop dismiss, `max-h-[90vh] overflow-y-auto`), Color Rush post-draw `Draw Card` disable + highlighted `Pass` + dynamic `Color` sort button & non-interleaving color sort, `ToastStack` repositioning (`inset-x-4 top-20 sm:right-4`) with hover/focus pause & larger `×` button, Leave-Match confirmation modal with `"Return to Builder"` for Studio playtests, `HouseRulesDesignerTab` stable React keys preventing `Rule ID` focus loss, duplicate CTA removals (`LobbyBrowserView`, `GameBuilderView`), plain-English copy cleanups (`3♠`, bomb tiers, winner/loser ranks, generalized Guest Entry), `PresetPreviewModal` representative special-card sampling, `WildPickerModal` remaining hand counts, distinct `OpponentSeat` bot initials (`BN`/`BO`/`BA`) with fixed status-row height & `whitespace-nowrap` `BOT` badge, responsive `PlayerHand`/`CenterPile` without vertical clipping or overflow, `TopBar` `390px` mobile truncation fix, and `PlayingCard` `<button>` `focus-visible` ring + accessible modals across the app.
    - **Track B (`packages/engine`, `packages/protocol`, `apps/server`, `apps/web`):** Added 100% data-driven casino primitives (`meta.category`, `minPlayers >= 1` for house-banked `blackjack_table`, `decksCount` up to `8`, `zones.communityBoard`/`dealerHand`, `rotate_button`, `hand_settlement`, `chip_stack`, `HouseRulePatch.whenValue`, `BlackjackTablePlayRulesSchema`, `BettingShowdownPlayRulesSchema`), pure 5–7 card Poker evaluator (`poker-evaluator.ts`), multi-way all-in side pots & clockwise odd-chip distribution (`side-pots.ts`), `blackjack-engine.ts` (shoe reshuffle, dealer peek, 3:2 naturals, double/double-after-split, pair split, soft-17 toggle), `poker-engine.ts` (heads-up blind order, min-raise, short all-in non-reopening, early fold wins, bust-outs, showdown), strict hidden-card isolation in `visibility.ts`, Casual/Standard bot AI for Blackjack & Hold'em, `BLACKJACK_PRESET` & `TEXAS_HOLDEM_PRESET` built-ins, `RoomManager` `betting`/`hand_settlement` bot scheduling, `CasinoFloorView` (Quick Seat solo/bots + Host Table + Open Casino Tables), `BlackjackTable`, `PokerTable`, and `ChipBadge`.
  - Verified commands:
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/`, `apps/web/dist/`)
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd test` — passed (`27` test files, `90` tests passing: `42` in `@talo/engine`, `6` in `@talo/protocol`, `12` in `@talo/server`, `30` in `@talo/web`)
  - Live E2E verification: Browser session verified against freshly-built `@talo/server` (`127.0.0.1:3011`) and `@talo/web` (`127.0.0.1:5174`) covering Guest Entry, `390px` mobile `TopBar`, `CreateRoomModal` persistence & `Escape`, `Color Rush` `Color` sort & post-draw disable/Pass highlight, `Leave` confirmation modal, `Murlan` clone `Rule ID` focus stability & `Return to Builder`, Casino Floor, full `Blackjack` hand (`+70` chip win on Dealer bust & Hand 2 deal), and full `Texas Hold'em` hand (Pre-Flop through River Showdown `One Pair, Kings` `+40` & Hand 2 blind/button rotation) with `0` console errors and `0` HTTP `>= 400` responses.
- **Phase 7 — Visual Upgrade, Customizable Table/Card Themes & Table Polish: COMPLETE**
  - Scope:
    - **Bespoke Tabletop & Card Art (`apps/web/public/themes/`):** 14 curated visual assets — 12 generated via `image-generator` (Nano Banana) and visually inspected (5 dark-first woven felt baize textures: `obsidian-gold.jpg`, `monte-carlo-emerald.jpg`, `royal-velvet-burgundy.jpg`, `midnight-sapphire.jpg`, `smoked-walnut-slate.jpg`; 3 symmetrical card backs: `talo-gold-filigree.jpg`, `royal-crimson-crest.jpg`, `celestial-midnight.jpg`; 4 copperplate-engraved Royal Gilded emblems on flat `#FAF6EC` ivory: `royal-jack.jpg`, `royal-queen.jpg`, `royal-king.jpg`, `joker-black.jpg`), plus 2 precision hand-crafted vector SVGs authored after Nano Banana hit its HTTP 429 quota limit (`emerald-guilloche.svg` rosette card back and `joker-red.svg` crimson/gold harlequin sunburst crest).
    - **Centralized Theme Registry & Live Picker (`apps/web`):** Added `apps/web/src/config/themes.ts` (`TABLE_FELTS`, `CARD_BACKS`, `CARD_FACES`, `ROYAL_GILDED_EMBLEMS`, unified `CARD_COLOR_PALETTE` replacing duplicated maps in `PlayingCard`, `CenterPile`, and `WildPickerModal`, `applyFeltCssVariables`, `preloadThemeAssets`), `localStorage` persistence with per-field validation/fallback in `storage.ts`, Zustand theme slice in `useAppStore.ts`, tactile card surface CSS classes & dynamic `--felt-*`/`--accent-contrast` tokens in `index.css` (zero remaining hardcoded `#0E0F12` in `apps/web/src`), upgraded `CardBack` and `PlayingCard` across all 4 face styles (`Classic Ivory`, `Royal Gilded` w/ `mix-blend-multiply` emblems, `Noir Slate` w/ luminous Color Rush & standard inks, `Tournament 4-Color` w/ blue diamonds, emerald clubs & jumbo indices), `.table-felt-preview` trays in `DeckDesignerTab` & `PresetPreviewModal`, and right-side slide-over `ThemePickerDrawer` accessible from both `TopBar` and the in-match `MatchTableView` HUD.
    - **Phase 6 Live E2E Table & Toast Polish (`apps/web`):** Tightened vertical rhythm & converted `BlackjackTable` settlement banner to a compact horizontal bar so `Next Hand` fits above the fold at `1440×900` with AI tablemates seated; gated `PokerTable` `Main`/`Side N` pills on `poker.allInPlayerIds.length > 0 && poker.pots.length > 1`; repositioned `ToastStack` to `inset-x-3 top-28 sm:inset-x-auto sm:bottom-5 sm:right-4 sm:top-auto` to clear Table HUD buttons.
  - Verified commands:
    - `pnpm.cmd build` — passed (`packages/engine/dist/`, `packages/protocol/dist/`, `apps/server/dist/`, `apps/web/dist/` including all 14 theme assets under `apps/web/dist/themes/`)
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd test` — passed (`28` test files, `97` tests passing: `42` in `@talo/engine`, `6` in `@talo/protocol`, `12` in `@talo/server`, `37` in `@talo/web`)
  - Live E2E verification: Browser session verified against `@talo/server` (`127.0.0.1:3011`) and `@talo/web` (`127.0.0.1:5174`) covering `14/14` theme assets returning HTTP `200`, `localStorage` persistence across reload, live mid-game theme switching across Murlan, Color Rush, Blackjack, and Texas Hold'em, Blackjack `Next Hand` button bottom `872px <= 900px` at `1440×900` with AI tablemates seated & settlement visible, Hold'em Pre-Flop `Pot 30` with zero `Main:`/`Side 1:` pills, bottom-right `"Custom game saved"` toast (`y=808.5..880`) clearing HUD (`y=78..104`), and `390×844` mobile zero horizontal overflow (`382px <= 390px`) with `0` console errors and `0` HTTP `>= 400` responses.
- **Phase 8 — Table Experience, Audio, Match History & Ergonomics: COMPLETE**
  - Scope (`apps/web` only — zero changes to `packages/engine`, `packages/protocol`, or `apps/server`):
    - **Web Audio Tabletop Soundscape:** Added zero-dependency synthesized foley in `apps/web/src/lib/sound.ts` (`card_play`, `card_draw`, `card_select`, `bomb`, `pass_check`, `chip`, `your_turn`, `win`, `loss_fold`, `error`), `localStorage` persistence (`talo:sound`) in `storage.ts`, Zustand audio slice & automatic event-driven triggers in `useAppStore.ts`, and `SoundControl.tsx` (volume popover + mute toggle in `TopBar`, compact mute toggle in `MatchTableView` HUD).
    - **Match History & Career Stats:** Wired existing SQLite `GET /api/matches/results` endpoints in `api.ts`, added `history-utils.ts` (`matchIncludesPlayer` by `playerId` or case-insensitive `displayName`, `computeCareerStats`, duration/relative-time formatting), built `MatchHistoryView.tsx` as a 4th `TopBar` nav tab (`History`) with 4-card KPI summary, `My Matches` / `All Tables` toggle, game filter, and Match Scorecard modal with `"Play Again vs Bots"`.
    - **Unified `TableInfoDrawer` & Enriched Activity Log:** Expanded `hand-utils.ts` with `formatActivityLogEntry` covering all classic, Blackjack, and Texas Hold'em events (retaining `80` events per match in `useAppStore.ts`); added right-side slide-over `TableInfoDrawer.tsx` with 3 tabs (**Activity Log**, **Rules & Guide** including dynamic mode rules + 10-tier Poker Hand Rankings cheatsheet, and **Shortcuts**), opened via HUD `Log` and `Rules` buttons.
    - **Keyboard Shortcuts & Drag-Swipe Hand Selection:** Added `useTableShortcuts.ts` (ignoring inputs/modifiers/modals) covering classic/Color Rush (`Enter`/`Space`, `P`, `D`, `S`), Blackjack (`Enter`/`Space`, `H`, `S`, `D`, `X`), Hold'em (`F`, `C`, `R`, `A`, `Enter`/`Space`), and global table keys (`M`, `L`, `?`, `Esc`) with desktop-only `<kbd aria-hidden="true">` hints; added bidirectional click-and-drag swipe multi-card selection in `PlayerHand.tsx` (deferring elevated `zIndex` while dragging so left-to-right and right-to-left swipes both work smoothly).
    - **Viewport & Bundle Optimization:** Tightened `BlackjackTable.tsx` spacing & scaled viewer cards to `size="md"` when tablemates are seated (`size="lg"` solo); added `React.lazy` + `<Suspense>` splitting across views/tables/drawers and Vite `manualChunks` (`vendor-react`, `vendor-motion`, `vendor-socket`, `vendor-icons`, `talo-engine`), eliminating the `> 500 kB` chunk warning (`index` main entry `162.83 kB`, `39.34 kB` gzip).
  - Verified commands:
    - `pnpm.cmd typecheck` — passed (`pnpm -r typecheck` across all 4 packages)
    - `pnpm.cmd build` — passed (`0` `> 500 kB` chunk warnings; largest chunk `vendor-react` `223.83 kB`)
    - `pnpm.cmd test` — passed (`29` test files, `106` tests passing: `42` in `@talo/engine`, `6` in `@talo/protocol`, `12` in `@talo/server`, `46` in `@talo/web`)
  - Live E2E verification: Browser session verified against `@talo/server` (`127.0.0.1:3011`) and `@talo/web` (`127.0.0.1:5174`) covering `0` console errors, `0` HTTP `>= 400`, audio mute/volume `localStorage` persistence across reload, `TableInfoDrawer` (`Log`, `Rules & Guide` w/ 10-tier Poker Hand Rankings, `Shortcuts`), keyboard shortcuts (`s`, `m`, `l`, `Escape`, `Enter`, `c`), **bidirectional drag-swipe selection (3/3 cards: `Play (3)` / `Clear (3)`)**, Hold'em Pre-Flop `Pot 30` with zero `Main:`/`Side 1:` pills, live SQLite 5-hand Solo Blackjack record appearing in `History` (`1` match, `100%` win rate, `Scorecard` standings & house rules), and `390×844` mobile `0px` horizontal overflow across `Lobbies` & `History`. *(Note: `Blackjack` with 2 AI bots measured `Next Hand` `bottom = 914px` in the subagent's ~`980px`-wide pane; `size="md"` tablemate scaling applied, and solo / `1440×900` fit cleanly.)*
- **Phase 9 — Social Multiplayer (Table Chat, Turn Timers & Spectators) or New Declarative Genre: NEXT**

## Non-Negotiable Conventions for Phase 2+
1. Validate all client Socket.IO intents and REST payloads with shared Zod schemas in `packages/protocol`.
2. Server rooms hold the authoritative `MatchState` and emit `filterStateForPlayer(state, playerId)` individually per socket—never broadcast raw `MatchState`.
3. Lobby house-rule UI and server validation must read `preset.houseRules` dynamically and apply via `applyHouseRules(preset, overrides)`.
4. Persist emitted `MatchResult` objects to SQLite on `match_ended`.
