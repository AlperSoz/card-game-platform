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
- **Phase 6 — Match History, UX Polish, Packaging & Ranked/Profile Extensions: NEXT**

## Non-Negotiable Conventions for Phase 2+
1. Validate all client Socket.IO intents and REST payloads with shared Zod schemas in `packages/protocol`.
2. Server rooms hold the authoritative `MatchState` and emit `filterStateForPlayer(state, playerId)` individually per socket—never broadcast raw `MatchState`.
3. Lobby house-rule UI and server validation must read `preset.houseRules` dynamically and apply via `applyHouseRules(preset, overrides)`.
4. Persist emitted `MatchResult` objects to SQLite on `match_ended`.
