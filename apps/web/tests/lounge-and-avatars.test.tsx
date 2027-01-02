import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_AVATAR_CONFIG } from "@talo/protocol";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { describe, expect, it, vi } from "vitest";
import { AvatarPortrait } from "../src/components/avatar/AvatarPortrait.js";
import { BlackjackTable } from "../src/components/casino/BlackjackTable.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { ThemePickerDrawer } from "../src/components/layout/ThemePickerDrawer.js";
import Avatar3DPreview from "../src/components/lounge3d/Avatar3DPreview.js";
import {
  buildProceduralSeatActor,
  updateSeatActorAnimation
} from "../src/components/lounge3d/character-builder.js";
import {
  computeResponsiveCameraConfig,
  get3DSeatPlacements,
  getAutoTableScaleForSeatCount,
  getCameraConfigForSeatCount,
  getDealer3DPlacement,
  getTableDimensions,
  getViewer3DPlacement,
  DEALER_CARD_ANCHOR,
  LOUNGE_BLACKJACK_CAMERA_CONFIG,
  LOUNGE_CAMERA_CONFIG,
  LOUNGE_SELF_VIEW_CAMERA_CONFIG,
  LOUNGE_WIDE_CAMERA_CONFIG,
  POKER_COMMUNITY_SLOTS,
  POKER_HUD_ANCHOR,
  POKER_MUCK_ANCHOR,
  POKER_VIEWER_BET_ANCHOR,
  TABLE_DIMENSIONS,
  TABLE_SCALE_PRESETS
} from "../src/components/lounge3d/scene-layout.js";
import { createFirstPersonHandsRig } from "../src/components/lounge3d/fp-hands.js";
import { createProceduralTextureSet } from "../src/components/lounge3d/procedural-textures.js";
import {
  createLoungeTable,
  createSharedLoungeChairFactory
} from "../src/components/lounge3d/table-and-room.js";
import {
  createLoungeTableCardsController,
  POKER_CARD_SCALE
} from "../src/components/lounge3d/table-cards.js";
import {
  createLoungeTableChipsController,
  decomposeBankrollColumns,
  decomposeChips
} from "../src/components/lounge3d/table-chips.js";
import { ActionBar } from "../src/components/table/ActionBar.js";
import { CenterPile } from "../src/components/table/CenterPile.js";
import { LoungeSeatOverlay } from "../src/components/table/LoungeSeatOverlay.js";
import { LoungeTableStage } from "../src/components/table/LoungeTableStage.js";
import { resolveGraphicsQualityTier } from "../src/config/graphics.js";
import { getLoungeBackdropForContext } from "../src/config/themes.js";
import {
  resolveEffectiveTableView,
  useEffectiveTableView
} from "../src/hooks/useEffectiveTableView.js";
import { useAppStore } from "../src/store/useAppStore.js";

describe("3D Lounge, Noir Animals & AvatarPortrait", () => {
  it("renders all SVG avatar layers in fixed z-order, skips hair on Noir Animals, and supports kind:sprite overrides", () => {
    const { container } = render(
      <AvatarPortrait
        variant="bust"
        label="Test Player"
        avatar={{
          base: "base-golden-olive",
          outfit: "outfit-ivory-vest",
          hair: "hair-wavy-bob",
          eyewear: "eyewear-gold-rounds",
          jewelry: "jewelry-pearl-studs"
        }}
      />
    );

    const parts = Array.from(
      container.querySelectorAll("[data-avatar-part]")
    ).map((el) => el.getAttribute("data-avatar-part"));
    expect(parts).toEqual(["base", "outfit", "jewelry", "hair", "eyewear"]);

    // Noir Animal base skips human hair layer so sculpted ears stay unobstructed
    const foxRender = render(
      <AvatarPortrait
        variant="bust"
        avatar={{
          ...DEFAULT_AVATAR_CONFIG,
          base: "base-noir-fox",
          hair: "hair-wavy-bob"
        }}
      />
    );
    const foxParts = Array.from(
      foxRender.container.querySelectorAll("[data-avatar-part]")
    ).map((el) => el.getAttribute("data-avatar-part"));
    expect(foxParts).not.toContain("hair");
    expect(
      foxRender.container.querySelector('[data-avatar-species="fox"]')
    ).not.toBeNull();

    // Verify future Blender .webp sprite swap-readiness without UI changes
    const spriteRender = render(
      <AvatarPortrait
        variant="bust"
        avatar={DEFAULT_AVATAR_CONFIG}
        layerOverrides={{
          outfit: {
            kind: "sprite",
            src: "/themes/lounge/outfit-sample.webp"
          },
          hair: {
            kind: "sprite",
            backSrc: "/themes/lounge/hair-back.webp",
            src: "/themes/lounge/hair-front.webp"
          }
        }}
      />
    );

    expect(
      spriteRender.container.querySelector('[data-avatar-sprite="outfit"]')
        ?.getAttribute("src")
    ).toBe("/themes/lounge/outfit-sample.webp");
  });

  it("resolves responsive 3D Lounge defaults accurately", () => {
    // Narrow mobile (<768px) defaults to Classic under "auto", but honors explicit 3D Lounge opt-in
    expect(resolveEffectiveTableView("auto", false, false)).toBe("classic");
    expect(resolveEffectiveTableView("lounge-3d", false, false)).toBe("lounge-3d");
    // Tablet (768–1023px) defaults Classic, opts in to 3D
    expect(resolveEffectiveTableView("auto", true, false)).toBe("classic");
    expect(resolveEffectiveTableView("lounge-3d", true, false)).toBe("lounge-3d");
    // Desktop (>=1024px) defaults 3D Lounge, toggles cleanly to Classic
    expect(resolveEffectiveTableView("auto", true, true)).toBe("lounge-3d");
    expect(resolveEffectiveTableView("classic", true, true)).toBe("classic");
  });

  it("computes zoomed-out portrait camera framing and graphics quality tiers", () => {
    const desktop = computeResponsiveCameraConfig(LOUNGE_CAMERA_CONFIG, 1.6, {
      opponentCount: 3
    });
    expect(desktop).toEqual(LOUNGE_CAMERA_CONFIG);

    const mobile = computeResponsiveCameraConfig(LOUNGE_CAMERA_CONFIG, 0.65, {
      opponentCount: 5
    });
    expect(mobile.position[2]).toBeGreaterThan(LOUNGE_CAMERA_CONFIG.position[2]);
    expect(mobile.position[1]).toBeGreaterThan(LOUNGE_CAMERA_CONFIG.position[1]);
    expect(mobile.fov).toBeLessThanOrEqual(64);
    expect(mobile.fov).toBeGreaterThan(LOUNGE_CAMERA_CONFIG.fov);

    expect(
      resolveGraphicsQualityTier("auto", { viewportWidth: 390, viewportHeight: 844, isCoarsePointer: true, hardwareConcurrency: 4 })
    ).toBe("performance");
    expect(
      resolveGraphicsQualityTier("auto", { viewportWidth: 844, viewportHeight: 390, isCoarsePointer: true, hardwareConcurrency: 8 })
    ).toBe("performance");
    expect(
      resolveGraphicsQualityTier("auto", { viewportWidth: 1024, viewportHeight: 768, isCoarsePointer: false, hardwareConcurrency: 8 })
    ).toBe("balanced");
    expect(
      resolveGraphicsQualityTier("auto", { viewportWidth: 1440, viewportHeight: 900, isCoarsePointer: false, hardwareConcurrency: 12 })
    ).toBe("high");
    expect(resolveGraphicsQualityTier("high", { viewportWidth: 390, viewportHeight: 844 })).toBe("high");
  });

  it("gates 3D Lounge on portrait phones behind a Rotate-to-Landscape prompt with Classic fallback", () => {
    const origW = window.innerWidth;
    const origH = window.innerHeight;
    const origClientW = Object.getOwnPropertyDescriptor(document.documentElement, "clientWidth");
    const origPref = useAppStore.getState().tableViewPreference;
    try {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
      Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: 844 });
      Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: 390 });
      useAppStore.setState({ tableViewPreference: "lounge-3d" });

      render(
        <LoungeTableStage
          feltId="obsidian-gold"
          cardBackId="talo-gold-filigree"
          seats={[]}
        />
      );
      expect(screen.getByTestId("lounge-rotate-landscape-prompt")).toBeInTheDocument();
      expect(screen.queryByTestId("lounge-3d-canvas")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Switch to Classic View/i }));
      expect(useAppStore.getState().tableViewPreference).toBe("classic");
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: origW });
      Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: origH });
      if (origClientW) {
        Object.defineProperty(document.documentElement, "clientWidth", origClientW);
      } else {
        delete (document.documentElement as unknown as Record<string, unknown>).clientWidth;
      }
      useAppStore.setState({ tableViewPreference: origPref });
    }
  });

  it("computes seated 3D oval placements and reserves top-center for Blackjack dealer", () => {
    const threeOpps = get3DSeatPlacements(3);
    expect(threeOpps).toHaveLength(3);
    // Side seats sit closer to camera (greater z) than center across-table seat
    expect(threeOpps[0]!.z).toBeGreaterThan(threeOpps[1]!.z);
    expect(threeOpps[2]!.z).toBeGreaterThan(threeOpps[1]!.z);

    const bjSeats = get3DSeatPlacements(2, { reserveTopCenter: true, mode: "blackjack" });
    expect(bjSeats).toHaveLength(2);
    expect(bjSeats.every((s) => s.slot !== "top-center")).toBe(true);
    expect(getDealer3DPlacement().slot).toBe("top-center");
    // Blackjack near-crescent seats sit closer to viewer & away from Dealer,
    // and cardYawRad is flipped 180° so card tops face inward (7 closer to middle!)
    expect(bjSeats[0]!.z).toBeGreaterThan(getDealer3DPlacement().z);
    expect(bjSeats[0]!.cardYawRad).toBeLessThan(0);
    expect(bjSeats[1]!.cardYawRad).toBeGreaterThan(0);

    // 6-player Poker spreads 5 opponents evenly around the visible horseshoe (~51° spacing)
    const fiveOpps = get3DSeatPlacements(5, { mode: "standard" });
    expect(fiveOpps).toHaveLength(5);
    expect(fiveOpps[0]!.slot).toBe("lower-left");
    expect(fiveOpps[2]!.slot).toBe("top-center");
    expect(fiveOpps[4]!.slot).toBe("lower-right");
    expect(fiveOpps[0]!.z).toBeGreaterThan(fiveOpps[1]!.z);
    expect(fiveOpps[1]!.z).toBeGreaterThan(fiveOpps[2]!.z);

    // Self-View placement & camera
    const viewerSeat3d = getViewer3DPlacement();
    expect(viewerSeat3d.z).toBeGreaterThan(0);
    expect(LOUNGE_SELF_VIEW_CAMERA_CONFIG.position[2]).toBeLessThan(0);

    // Default table scale is locked to `compact`
    expect(TABLE_DIMENSIONS.scaleId).toBe("compact");
    expect(TABLE_DIMENSIONS.rx).toBe(TABLE_SCALE_PRESETS.compact.rx);
    expect(getTableDimensions("compact").rx).toBe(TABLE_SCALE_PRESETS.compact.rx);
    expect(TABLE_SCALE_PRESETS.compact.rx).toBeLessThan(TABLE_SCALE_PRESETS.balanced.rx);
    expect(TABLE_SCALE_PRESETS.balanced.rx).toBeLessThan(TABLE_SCALE_PRESETS.wide.rx);

    // Unified higher camera framing for 1–3 opponents; widens for 4+ opponents (5+ player balanced oval)
    expect(getCameraConfigForSeatCount(1)).toEqual(LOUNGE_CAMERA_CONFIG);
    expect(getCameraConfigForSeatCount(3)).toEqual(LOUNGE_CAMERA_CONFIG);
    expect(getCameraConfigForSeatCount(4)).toEqual(LOUNGE_WIDE_CAMERA_CONFIG);
    expect(getCameraConfigForSeatCount(5)).toEqual(LOUNGE_WIDE_CAMERA_CONFIG);
    expect(LOUNGE_CAMERA_CONFIG.position[1]).toBeGreaterThanOrEqual(1.9);
    expect(LOUNGE_WIDE_CAMERA_CONFIG.position[2]).toBeGreaterThan(
      LOUNGE_CAMERA_CONFIG.position[2]
    );
    // Shared chair factory creates & disposes cleanly with zero leaks
    const chairs = createSharedLoungeChairFactory();
    expect(chairs.createChair().children.length).toBeGreaterThan(0);
    chairs.dispose();
    // Multi-chip stacks avoid single lonely wafers for 60–100 bets
    expect(decomposeChips(60).length).toBeGreaterThanOrEqual(4);
    expect(decomposeChips(100).length).toBeGreaterThanOrEqual(4);
    // First-person hands rig mounts & switches modes/avatars cleanly in jsdom
    const fpRig = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fpRig.setMode("hold_cards");
    fpRig.setPeeking(true);
    fpRig.triggerActionReach();
    fpRig.update(0.016, 1.0, false);
    fpRig.setAvatar({ ...DEFAULT_AVATAR_CONFIG, base: "base-noir-fox" });
    fpRig.dispose();
  });

  it("manages 3D table cards (trick pile, blackjack flip, poker slots) and chip slide animations with clean disposal", () => {
    const textures = createProceduralTextureSet();
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.webp",
      textures
    );
    const sampleCard = (
      id: string,
      rank: string,
      suit: "spades" | "hearts" | "clubs" | "diamonds"
    ) => ({
      instanceId: id,
      templateId: `${rank}_${suit}`,
      name: `${rank} of ${suit}`,
      rank,
      rankValue: 3,
      suit,
      color: suit === "hearts" || suit === "diamonds" ? "red" : "black",
      tags: [],
      effects: []
    });
    const seatLookup = {
      cardAnchorBySeatId: new Map([["bot_1", { x: -1.1, z: -0.4 }]]),
      seatOriginBySeatId: new Map([["bot_1", { x: -2.1, z: -0.9 }]]),
      seatYawBySeatId: new Map([["bot_1", 1.1]])
    };

    // Trick pile: layered plays flat on felt (tilt = 0) + sweep clear
    cardsCtrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [
          { playKey: "p1", actorId: "bot_1", cards: [sampleCard("c1", "3", "spades")] },
          { playKey: "p2", actorId: "viewer", cards: [sampleCard("c2", "5", "hearts"), sampleCard("c3", "5", "clubs")] }
        ],
        drawPileCount: 12,
        drawPileClickable: true
      },
      seatLookup,
      false
    );
    cardsCtrl.tick(0.5, true);
    expect(cardsCtrl.group.children.length).toBe(2);
    // All table cards rest flat with zero tilt
    const cardsLayer = cardsCtrl.group.children[0]!;
    for (const cardGroup of cardsLayer.children) {
      expect(cardGroup.rotation.x).toBe(0);
    }

    // Clear trick sweeps cards off smoothly
    cardsCtrl.updateSpec({ mode: "trick_pile", plays: [] }, seatLookup, false);
    cardsCtrl.tick(0.5, false);

    // Blackjack hole card keeps stable key `bj:dealer:slot-hole` flipping in-place!
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [sampleCard("d1", "A", "spades")],
        dealerCardCount: 2,
        dealerHoleHidden: true,
        seatHands: [{ seatId: "bot_1", hands: [{ handId: "h1", cards: [sampleCard("b1", "9", "clubs")] }] }],
        viewerHands: [{ handId: "vh1", cards: [sampleCard("v1", "10", "diamonds"), sampleCard("v2", "J", "spades")], isActive: true }]
      },
      seatLookup,
      true
    );
    const dealerCountBefore = cardsLayer.children.length;
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [sampleCard("d1", "A", "spades"), sampleCard("d2", "K", "hearts")],
        dealerCardCount: 2,
        dealerHoleHidden: false,
        seatHands: [{ seatId: "bot_1", hands: [{ handId: "h1", cards: [sampleCard("b1", "9", "clubs")] }] }],
        viewerHands: [{ handId: "vh1", cards: [sampleCard("v1", "10", "diamonds"), sampleCard("v2", "J", "spades")], isActive: true }]
      },
      seatLookup,
      true
    );
    cardsCtrl.tick(0.4, true);
    expect(cardsLayer.children.length).toBe(dealerCountBefore);

    // Poker board slots + folded face-down seats + showdown revealed hand
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        communityCards: [
          sampleCard("k1", "A", "hearts"),
          sampleCard("k2", "K", "hearts"),
          sampleCard("k3", "Q", "hearts")
        ],
        winningCardIds: new Set(["k1", "k2"]),
        revealedHands: [],
        foldedSeats: [{ seatId: "bot_1" }]
      },
      seatLookup,
      true
    );
    cardsCtrl.tick(0.4, true);
    // 3 board cards (face up) + 2 folded cards (face down: flip = PI)
    const foldedMeshes = cardsLayer.children.filter((g) => Math.abs(g.rotation.z - Math.PI) < 0.01);
    expect(foldedMeshes.length).toBe(2);
    cardsCtrl.setCardFaceId("noir-slate");
    cardsCtrl.tick(0.4, true);
    cardsCtrl.dispose();

    // 3D Chip stacks & felt-slide animations
    const chipsCtrl = createLoungeTableChipsController(textures);
    chipsCtrl.setStaticStacks([
      { id: "pot:center", anchor: { x: 0, z: -0.5 }, amount: 180 },
      { id: "bet:viewer", anchor: { x: 0, z: 0.34 }, amount: 50 }
    ]);
    chipsCtrl.queueAnimations(
      [
        {
          id: "anim-1",
          amount: 50,
          from: { x: 0, z: 1.5 },
          to: { x: 0, z: -0.5 },
          kind: "wager"
        }
      ],
      false
    );
    chipsCtrl.tick(0.3, false);
    chipsCtrl.tick(0.4, false);
    chipsCtrl.dispose();
    textures.dispose();
  });

  it("builds procedural 3D PBR actors for Humans, Noir Animals, and House Dealer and animates/disposes cleanly", () => {
    const variants = [
      { ...DEFAULT_AVATAR_CONFIG, base: "base-warm-ivory", outfit: "outfit-ivory-vest", eyewear: "eyewear-gold-rounds", jewelry: "jewelry-pearl-studs" },
      { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-fox", outfit: "outfit-emerald-jacket", eyewear: "eyewear-tortoise-browline", jewelry: "jewelry-gold-lapel" },
      { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-hound", outfit: "outfit-crimson-tux", eyewear: "eyewear-brass-monocle", jewelry: "jewelry-signet-chain" },
      { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-panther", outfit: "outfit-noir-turtleneck", eyewear: "eyewear-amber-aviators", jewelry: "jewelry-ruby-cravat" },
      { ...DEFAULT_AVATAR_CONFIG, base: "base-cool-porcelain", outfit: "outfit-gilded-coat", eyewear: "eyewear-masquerade-mask", jewelry: "jewelry-deco-brooch" }
    ];

    for (const [idx, avatar] of variants.entries()) {
      const rig = buildProceduralSeatActor(avatar, {
        cardBackUrl: "/themes/cards/backs/talo-gold-filigree.webp",
        handCount: 4,
        seed: idx + 0.5
      });
      expect(rig.root.children.length).toBeGreaterThanOrEqual(2);
      expect(rig.cardFanGroup.children.length).toBe(4);
      rig.flickProgress = 1;
      updateSeatActorAnimation(
        rig,
        {
          isCurrentTurn: idx === 0,
          isFoldedOrPassed: false,
          lookYawTarget: 0.2,
          lookPitchTarget: 0.05,
          reducedMotion: false
        },
        0.016,
        1.2
      );
      rig.setCardBackUrl("/themes/cards/backs/royal-crimson-crest.webp");
      rig.dispose();
    }

    const dealer = buildProceduralSeatActor(DEFAULT_AVATAR_CONFIG, {
      cardBackUrl: "/themes/cards/backs/talo-gold-filigree.webp",
      isDealer: true,
      handCount: 0,
      seed: 0
    });
    expect(dealer.cardFanGroup.children.length).toBe(0);
    dealer.dispose();
  });

  it("renders slim overhead pills with hover/click detail popover in LoungeSeatOverlay", () => {
    render(
      <LoungeSeatOverlay
        fallbackMode
        registerPillRef={() => {}}
        seats={[
          {
            id: "bot_1",
            displayName: "Bot Nova",
            avatar: { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-fox" },
            isCurrentTurn: true,
            isBot: true,
            primaryMetric: "14",
            handCount: 14,
            secondarySummary: "120 pts · 14 cards",
            rankTitle: "King"
          }
        ]}
      />
    );

    const pillBtn = screen.getByRole("button", { name: /Bot Nova/i });
    expect(pillBtn).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(pillBtn);
    expect(screen.getByRole("dialog", { name: /Bot Nova details/i })).toBeInTheDocument();
    expect(screen.getByText("120 pts · 14 cards")).toBeInTheDocument();
    expect(screen.getByText("King")).toBeInTheDocument();
  });

  it("harmonizes backdrop inside LoungeTableStage and exposes 3D Lounge in ThemePickerDrawer", () => {
    expect(getLoungeBackdropForContext("obsidian-gold", false).id).toBe(
      "amber-speakeasy"
    );
    expect(getLoungeBackdropForContext("royal-velvet-burgundy", true).id).toBe(
      "velvet-salon"
    );

    const { container } = render(
      <LoungeTableStage
        feltId="obsidian-gold"
        cardBackId="talo-gold-filigree"
        seats={[
          {
            id: "p1",
            displayName: "PeerBesa",
            avatar: DEFAULT_AVATAR_CONFIG,
            isCurrentTurn: false,
            primaryMetric: "13",
            handCount: 13
          }
        ]}
        tableSurfaceSlot={<div>Center Cards</div>}
      />
    );
    expect(
      container
        .querySelector('[data-table-view="lounge-3d"]')
        ?.getAttribute("data-lounge-backdrop")
    ).toBe("amber-speakeasy");

    useAppStore.setState({
      isThemeDrawerOpen: true,
      avatar: { ...DEFAULT_AVATAR_CONFIG },
      cosmeticCatalog: [
        {
          id: "outfit-charcoal-blazer",
          category: "avatar_outfit",
          name: "Charcoal Blazer",
          subtitle: "Lounge Tailored",
          unlockRule: { type: "free" },
          isUnlocked: true,
          progress: null
        },
        {
          id: "outfit-emerald-jacket",
          category: "avatar_outfit",
          name: "Emerald Smoking Jacket",
          subtitle: "Salon Brass Trim",
          unlockRule: {
            type: "registered_account",
            label: "Free with Account"
          },
          isUnlocked: false,
          progress: null
        }
      ]
    });

    render(<ThemePickerDrawer />);

    expect(screen.getByRole("button", { name: /3D Lounge/i })).toBeInTheDocument();
    expect(screen.getByText(/Avatar & Wardrobe/i)).toBeInTheDocument();

    const emeraldBtn = screen.getByRole("button", {
      name: /Emerald Smoking Jacket/i
    });
    expect(emeraldBtn).toHaveAttribute("data-locked", "true");

    // Switch to Base tab and select Red Fox Noir Animal
    fireEvent.click(screen.getByRole("tab", { name: "Base" }));
    fireEvent.click(screen.getByRole("button", { name: /Red Fox/i }));
    expect(useAppStore.getState().avatar.base).toBe("base-noir-fox");

    useAppStore.setState({ isThemeDrawerOpen: false });
  });

  it("allows 3D Lounge opt-in on narrow mobile (<768px) and stays Classic under auto", () => {
    const originalInnerWidth = window.innerWidth;
    const originalClientWidth = Object.getOwnPropertyDescriptor(
      document.documentElement,
      "clientWidth"
    );
    const originalMatchMedia = window.matchMedia;
    const originalPref = useAppStore.getState().tableViewPreference;

    let currentWidth = 390;
    const setViewportWidth = (w: number) => {
      currentWidth = w;
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: w
      });
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: w
      });
    };

    window.matchMedia = ((query: string) => ({
      matches: query.includes("768px")
        ? currentWidth >= 768
        : query.includes("1024px")
          ? currentWidth >= 1024
          : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    })) as typeof window.matchMedia;

    function ViewProbe() {
      const state = useEffectiveTableView();
      return (
        <div
          data-testid="view-probe"
          data-effective={state.effectiveView}
          data-can-3d={String(state.canUseLounge3d)}
          data-narrow={String(state.isNarrowMobile)}
        />
      );
    }

    try {
      setViewportWidth(390);
      useAppStore.setState({ tableViewPreference: "lounge-3d" });

      render(<ViewProbe />);
      const probe = screen.getByTestId("view-probe");
      expect(probe).toHaveAttribute("data-effective", "lounge-3d");
      expect(probe).toHaveAttribute("data-can-3d", "true");
      expect(probe).toHaveAttribute("data-narrow", "true");

      act(() => {
        useAppStore.setState({ tableViewPreference: "auto" });
      });
      expect(probe).toHaveAttribute("data-effective", "classic");

      act(() => {
        setViewportWidth(1440);
        window.dispatchEvent(new Event("resize"));
      });
      expect(probe).toHaveAttribute("data-effective", "lounge-3d");
      expect(probe).toHaveAttribute("data-can-3d", "true");
      expect(probe).toHaveAttribute("data-narrow", "false");
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: originalInnerWidth
      });
      if (originalClientWidth) {
        Object.defineProperty(
          document.documentElement,
          "clientWidth",
          originalClientWidth
        );
      } else {
        delete (
          document.documentElement as unknown as Record<string, unknown>
        ).clientWidth;
      }
      window.matchMedia = originalMatchMedia;
      useAppStore.setState({ tableViewPreference: originalPref });
    }
  });

  it("supports v5 3D held cards in LeftHold, palm-down LeftRest mode, Blackjack bet clearance, and safe missing-casino hooks", () => {
    const sampleCards = [
      {
        instanceId: "hold-as",
        templateId: "A_spades",
        name: "Ace of Spades",
        rank: "A",
        rankValue: 14,
        suit: "spades" as const,
        color: "black",
        tags: [],
        effects: []
      },
      {
        instanceId: "hold-kh",
        templateId: "K_hearts",
        name: "King of Hearts",
        rank: "K",
        rankValue: 13,
        suit: "hearts" as const,
        color: "red",
        tags: [],
        effects: []
      }
    ];

    const fpRig = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fpRig.setMode("hold_cards");
    fpRig.setWideCamera(true);
    fpRig.setHeldCards(sampleCards, "classic-ivory", 4);
    fpRig.update(0.016, 0.5, false);
    // Switching to table_rest hides held cards & engages palm-down LeftRest pose
    fpRig.setMode("table_rest");
    fpRig.update(0.016, 0.6, false);
    // Re-engaging hold_cards with >5 cards (e.g., Murlan) clears held 3D cards gracefully
    fpRig.setMode("hold_cards");
    fpRig.setHeldCards(
      Array.from({ length: 6 }, (_, i) => ({
        ...sampleCards[0]!,
        instanceId: `murlan-${i}`
      })),
      "noir-slate",
      4
    );
    fpRig.dispose();

    // Blackjack 2-seat pulled-in angles (164°/16°) keep busts in frame & betZ clears 3-card hands
    const bj2 = get3DSeatPlacements(2, { reserveTopCenter: true, mode: "blackjack" });
    expect(bj2).toHaveLength(2);
    expect(Math.hypot(bj2[0]!.betX, bj2[0]!.betZ)).toBeLessThan(
      Math.hypot(bj2[0]!.cardX, bj2[0]!.cardZ)
    );
    expect(Math.hypot(bj2[1]!.betX, bj2[1]!.betZ)).toBeLessThan(
      Math.hypot(bj2[1]!.cardX, bj2[1]!.cardZ)
    );

    // Mid-sweep setCardFaceId updates active & sweeping cards without crashing
    const textures = createProceduralTextureSet();
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg",
      textures
    );
    const seatLookup = {
      cardAnchorBySeatId: new Map(),
      seatOriginBySeatId: new Map()
    };
    cardsCtrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [{ playKey: "sweep-1", actorId: "viewer", cards: [sampleCards[0]!] }]
      },
      seatLookup,
      false
    );
    cardsCtrl.updateSpec({ mode: "trick_pile", plays: [] }, seatLookup, false);
    cardsCtrl.setCardFaceId("royal-gilded");
    cardsCtrl.tick(0.4, false);
    cardsCtrl.dispose();
    textures.dispose();

    // Hooks-above-return safety: both casino tables return null cleanly when `state.casino` is undefined
    const baseState = {
      matchId: "m-hooks",
      presetId: "blackjack",
      presetName: "Blackjack",
      phase: "playing" as const,
      roundNumber: 1,
      totalRounds: 1,
      turnNumber: 1,
      direction: 1 as const,
      currentTurnPlayerId: "p1",
      viewerPlayerId: "p1",
      viewerHand: [],
      players: [],
      activeTrick: { plays: [], combo: null, leadPlayerId: null, passCount: 0 },
      topPlayCard: null,
      activeSuit: null,
      activeColor: null,
      drawPileCount: 0,
      discardPileCount: 0,
      pendingDrawPenalty: 0,
      hasDrawnThisTurn: false,
      pendingExchanges: [],
      scoringMode: "points" as const,
      sessionEndMode: "rounds" as const,
      casino: undefined
    };

    const bjRender = render(
      <BlackjackTable
        state={baseState as never}
        room={null}
        definition={null}
        isSubmitting={false}
        onSubmitIntent={async () => true}
      />
    );
    expect(bjRender.container.firstChild).toBeNull();

    const pkRender = render(
      <PokerTable
        state={baseState as never}
        room={null}
        isSubmitting={false}
        onSubmitIntent={async () => true}
      />
    );
    expect(pkRender.container.firstChild).toBeNull();
  });

  it("supports v6 Avatar3DPreview fallback, compact3dMode CenterPile dedup, and Self-View focus pill", () => {
    // Avatar3DPreview falls back cleanly to AvatarPortrait without throwing when WebGL fails in jsdom
    const { container: avContainer } = render(
      <Avatar3DPreview avatar={DEFAULT_AVATAR_CONFIG} className="h-48 w-full" />
    );
    expect(avContainer.querySelector("[data-avatar-part]")).not.toBeNull();

    // CenterPile compact3dMode omits redundant verbose activity sentence when latestPlay exists
    const samplePlayCard = {
      instanceId: "cp-8c",
      templateId: "8_clubs",
      name: "8 of Clubs",
      rank: "8",
      rankValue: 8,
      suit: "clubs" as const,
      color: "black",
      tags: [],
      effects: []
    };
    render(
      <CenterPile
        compact3dMode
        definition={null}
        isViewerTurn={false}
        onDrawCard={() => {}}
        recentEvents={[
          {
            type: "cards_played",
            playerId: "bot_1",
            cards: [samplePlayCard],
            combo: {
              kind: "single",
              rankValue: 8,
              length: 1,
              overrideTier: 0,
              cards: [samplePlayCard]
            }
          } as never
        ]}
        state={{
          matchId: "m-cp",
          presetId: "murlan",
          presetName: "Murlan",
          phase: "playing",
          roundNumber: 1,
          totalRounds: 3,
          turnNumber: 2,
          direction: 1,
          currentTurnPlayerId: "p1",
          viewerPlayerId: "p1",
          viewerHand: [],
          players: [
            { playerId: "p1", displayName: "You", seatIndex: 0, handCount: 10, score: 0, hasPassed: false, finishedPlacement: null, roundPlacements: [], isActive: true, teamId: null },
            { playerId: "bot_1", displayName: "Bot Atlas", seatIndex: 1, handCount: 10, score: 0, hasPassed: false, finishedPlacement: null, roundPlacements: [], isActive: true, teamId: null }
          ],
          activeTrick: {
            plays: [
              {
                playerId: "bot_1",
                cards: [samplePlayCard],
                combo: { kind: "single", rankValue: 8, length: 1, overrideTier: 0, cards: [samplePlayCard] }
              }
            ],
            combo: { kind: "single", rankValue: 8, length: 1, overrideTier: 0, cards: [samplePlayCard] },
            leadPlayerId: "bot_1",
            passCount: 0
          },
          topPlayCard: null,
          activeSuit: null,
          activeColor: null,
          drawPileCount: 0,
          discardPileCount: 0,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          pendingExchanges: [],
          scoringMode: "points",
          sessionEndMode: "rounds"
        } as never}
      />
    );
    expect(screen.getByText("Bot Atlas")).toBeInTheDocument();
    expect(screen.queryByText(/Bot Atlas played 8 of Clubs/)).toBeNull();

    // LoungeTableStage Self-View hides tableSurfaceSlot/bottomHandSlot and focuses Return to Table
    let exited = false;
    render(
      <LoungeTableStage
        feltId="obsidian-gold"
        cardBackId="talo-gold-filigree"
        isSelfView
        onToggleSelfView={() => {
          exited = true;
        }}
        seats={[]}
        tableSurfaceSlot={<div>Hidden Surface</div>}
        bottomHandSlot={<div>Hidden Hand</div>}
      />
    );
    expect(screen.queryByText("Hidden Surface")).toBeNull();
    expect(screen.queryByText("Hidden Hand")).toBeNull();
    const returnBtn = screen.getByRole("button", { name: "Return to Table" });
    expect(returnBtn).toBeInTheDocument();
    expect(document.activeElement).toBe(returnBtn);
    fireEvent.click(returnBtn);
    expect(exited).toBe(true);
  });

  it("verifies v8 seated 6P camera, two-hand FP hold, BJ hole emissiveMap sync, customActors hygiene, and LoungeSeatOverlay a11y", () => {
    // 1. Zoomed-out 6P wide camera & tightened 5-opponent horseshoe
    expect(LOUNGE_WIDE_CAMERA_CONFIG.position[1]).toBeLessThanOrEqual(2.8);
    expect(LOUNGE_WIDE_CAMERA_CONFIG.position[2]).toBeLessThanOrEqual(5.2);
    expect(LOUNGE_WIDE_CAMERA_CONFIG.fov).toBeGreaterThanOrEqual(48);

    const fiveSeats = get3DSeatPlacements(5);
    expect(fiveSeats).toHaveLength(5);
    expect(fiveSeats[0]!.x).toBeLessThan(0);
    expect(fiveSeats[4]!.x).toBeGreaterThan(0);
    // Outer seats stay within tight seated arc (z <= ~0.12)
    expect(Math.abs(fiveSeats[0]!.z)).toBeLessThan(0.2);
    expect(Math.abs(fiveSeats[4]!.z)).toBeLessThan(0.2);

    // 2. bj:dealer:slot-hole reveal updates both map and emissiveMap
    const textures = createProceduralTextureSet();
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg",
      textures
    );
    const upCard = {
      instanceId: "d-up",
      templateId: "K_spades",
      name: "King of Spades",
      rank: "K",
      rankValue: 13,
      suit: "spades" as const,
      color: "black",
      tags: [],
      effects: []
    };
    const holeCard = {
      instanceId: "d-hole",
      templateId: "5_diamonds",
      name: "5 of Diamonds",
      rank: "5",
      rankValue: 5,
      suit: "diamonds" as const,
      color: "red",
      tags: [],
      effects: []
    };
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard],
        dealerCardCount: 2,
        dealerHoleHidden: true,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard, holeCard],
        dealerCardCount: 2,
        dealerHoleHidden: false,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    let checkedFaceMat = false;
    cardsCtrl.group.traverse((obj) => {
      if (obj instanceof Mesh && Array.isArray(obj.material)) {
        const fm = obj.material[2];
        if (fm instanceof MeshStandardMaterial && fm.map) {
          expect(fm.emissiveMap).toBe(fm.map);
          checkedFaceMat = true;
        }
      }
    });
    expect(checkedFaceMat).toBe(true);
    cardsCtrl.dispose();

    // 3. fp-hands two-hand hold mode & setWideCamera in table_rest
    const fpRig = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fpRig.setMode("hold_cards");
    fpRig.setHeldCards([], "classic-ivory", 4);
    fpRig.update(0.016, 0.2, false);
    const rightAnchor = fpRig.group.children[1]!;
    expect(rightAnchor.children.length).toBeGreaterThanOrEqual(3);
    // children[0] is chipTrickGroup, children[1] is humanRightHold, children[2] is humanRight
    expect(rightAnchor.children[1]!.visible).toBe(true);
    expect(rightAnchor.children[2]!.visible).toBe(false);
    fpRig.setWideCamera(true);
    fpRig.setMode("table_rest");
    fpRig.update(0.016, 0.3, false);
    expect(rightAnchor.children[1]!.visible).toBe(false);
    expect(rightAnchor.children[2]!.visible).toBe(true);
    expect(rightAnchor.scale.x).toBeCloseTo(0.78, 2);
    fpRig.dispose();

    // 4. customActors early return disposes cleanly without crashing
    const customProto = new Group();
    customProto.add(
      new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial())
    );
    const customRig = buildProceduralSeatActor(
      { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-fox" },
      {
        cardBackUrl: "/themes/cards/backs/talo-gold-filigree.jpg",
        handCount: 0,
        seed: 1,
        hideLowerBody: true,
        onTextureLoaded: () => {},
        glbAssets: {
          clubChair: null,
          characterBust: null,
          headHuman: null,
          headFox: null,
          headDoberman: null,
          headPanther: null,
          hairStyles: null,
          loungeRoom: null,
          fpHands: null,
          customActors: { "base-noir-fox": customProto }
        }
      }
    );
    customRig.dispose();
    customProto.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        if (o.material instanceof MeshStandardMaterial) o.material.dispose();
      }
    });
    textures.dispose();

    // 5a. Desktop default (hoverOnlyPills=false): pill visible by default, while revealContentOnHoverOnly hides bet badge until hover/tap
    const desktopPills = new Map<string, HTMLDivElement>();
    const desktopView = render(
      <LoungeSeatOverlay
        registerPillRef={(id, el) => {
          if (el) desktopPills.set(id, el);
        }}
        seats={[
          {
            id: "s-desk",
            displayName: "Bot Nova",
            avatar: DEFAULT_AVATAR_CONFIG,
            isCurrentTurn: false,
            primaryMetric: "960",
            handCount: 0,
            revealContentOnHoverOnly: true,
            revealedContent: <span data-testid="desk-bet-pill">Bet 40</span>
          }
        ]}
      />
    );
    const deskWrap = desktopView.container.querySelector("[data-seat-pill='s-desk']") as HTMLDivElement;
    expect(deskWrap.getAttribute("data-pill-visible")).toBe("true");
    expect(screen.queryByTestId("desk-bet-pill")).toBeNull();
    const deskHitbox = desktopView.container.querySelector("[data-seat-hitbox='s-desk']") as HTMLElement;
    fireEvent.mouseEnter(deskHitbox);
    expect(screen.getByTestId("desk-bet-pill")).toHaveTextContent("Bet 40");
    fireEvent.mouseLeave(deskHitbox);
    expect(screen.queryByTestId("desk-bet-pill")).toBeNull();
    desktopView.unmount();

    // 5b. Mobile (hoverOnlyPills=true): initializes hidden (tabIndex=-1), reveals pill & revealedContent on hitbox hover/tap, renders FOLD tag, closes dialog on Escape
    const pills = new Map<string, HTMLDivElement>();
    const { container } = render(
      <LoungeSeatOverlay
        hoverOnlyPills
        registerPillRef={(id, el) => {
          if (el) pills.set(id, el);
        }}
        seats={[
          {
            id: "s-fold",
            displayName: "Bot Echo",
            avatar: DEFAULT_AVATAR_CONFIG,
            isCurrentTurn: false,
            isFoldedOrPassed: true,
            primaryMetric: "980",
            inlineTag: "FOLD",
            handCount: 0,
            secondarySummary: "Stack 980 · folded",
            revealedContent: <span data-testid="mate-bet-pill">Bet 50</span>
          }
        ]}
      />
    );
    const pillWrap = container.querySelector("[data-seat-pill='s-fold']") as HTMLDivElement;
    expect(pillWrap.style.visibility).toBe("hidden");
    expect(pillWrap.getAttribute("data-pill-visible")).toBe("false");
    expect(screen.queryByTestId("mate-bet-pill")).toBeNull();
    const hitbox = container.querySelector("[data-seat-hitbox='s-fold']") as HTMLElement;
    expect(hitbox).not.toBeNull();
    expect(hitbox.tabIndex).toBe(-1);
    const pillBtn = pillWrap.querySelector("button")!;
    expect(pillBtn.tabIndex).toBe(-1);
    expect(screen.getByText("FOLD")).toBeInTheDocument();

    // Hovering the character hitbox reveals both pill and revealedContent; leaving hides both
    fireEvent.mouseEnter(hitbox);
    expect(pillWrap.getAttribute("data-pill-visible")).toBe("true");
    expect(screen.getByTestId("mate-bet-pill")).toHaveTextContent("Bet 50");
    fireEvent.mouseLeave(hitbox);
    expect(pillWrap.getAttribute("data-pill-visible")).toBe("false");
    expect(screen.queryByTestId("mate-bet-pill")).toBeNull();

    // Tapping the hitbox toggles visibility and Escape closes it
    fireEvent.click(hitbox);
    expect(pillWrap.getAttribute("data-pill-visible")).toBe("true");
    expect(screen.getByTestId("mate-bet-pill")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(pillWrap.getAttribute("data-pill-visible")).toBe("false");
    expect(screen.queryByTestId("mate-bet-pill")).toBeNull();

    // Simulate first projection revealing the pill before opening detail dialog
    pillWrap.style.visibility = "visible";
    pillWrap.style.opacity = "1";
    pillBtn.tabIndex = 0;
    fireEvent.click(pillBtn);
    expect(
      screen.getByRole("dialog", { name: "Bot Echo details" })
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Bot Echo details" })
    ).toBeNull();
  });

  it("verifies v9 seated-back chairs, Poker HUD above board, dynamic Murlan FP grip, hole swap identity, Escape stopPropagation, and unified stage slots", () => {
    // 1. Seated-back chairOffset < 0, inward 2P BJ angles, Poker board pushed forward below HUD strip
    const bj2 = get3DSeatPlacements(2, { mode: "blackjack" });
    expect(bj2[0]!.chairOffset).toBeLessThan(0);
    expect(bj2[1]!.chairOffset).toBeLessThan(0);
    expect(Math.abs(bj2[0]!.x)).toBeLessThan(2.05 * 1.26);
    expect(POKER_COMMUNITY_SLOTS[0]!.z).toBeGreaterThan(0);
    expect(POKER_HUD_ANCHOR.z).toBeLessThan(POKER_COMMUNITY_SLOTS[0]!.z);

    // 2. Dynamic Murlan two-hand fan grip widens symmetrically with card count
    const fp = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fp.setMode("hold_cards");
    fp.setHeldCards([], "classic-ivory", 4);
    fp.setFanCardCount(2);
    fp.update(0.016, 0, true);
    const grip2 = Math.abs(fp.group.children[0]!.position.x);
    fp.setFanCardCount(13);
    fp.update(0.016, 0, true);
    const grip13 = Math.abs(fp.group.children[0]!.position.x);
    fp.setFanCardCount(24);
    fp.update(0.016, 0, true);
    const grip24 = Math.abs(fp.group.children[0]!.position.x);
    expect(grip13).toBeGreaterThan(grip2);
    expect(grip24).toBeGreaterThan(grip13);
    expect(fp.group.children[1]!.position.x).toBeCloseTo(
      -fp.group.children[0]!.position.x,
      4
    );
    fp.dispose();

    // 3. bj:dealer:slot-hole specifically swaps both map & emissiveMap on reveal
    const textures = createProceduralTextureSet();
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg",
      textures
    );
    const upCard = {
      instanceId: "d9-up",
      templateId: "9_hearts",
      name: "9 of Hearts",
      rank: "9",
      rankValue: 9,
      suit: "hearts" as const,
      color: "red",
      tags: [],
      effects: []
    };
    const revealCard = {
      instanceId: "d9-hole",
      templateId: "6_clubs",
      name: "6 of Clubs",
      rank: "6",
      rankValue: 6,
      suit: "clubs" as const,
      color: "black",
      tags: [],
      effects: []
    };
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard],
        dealerCardCount: 2,
        dealerHoleHidden: true,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    const getDealerHoleMat = () => {
      let found: MeshStandardMaterial | null = null;
      const mats: MeshStandardMaterial[] = [];
      cardsCtrl.group.traverse((obj) => {
        if (obj instanceof Mesh && Array.isArray(obj.material)) {
          const fm = obj.material[2];
          if (fm instanceof MeshStandardMaterial) mats.push(fm);
        }
      });
      found = mats[1] ?? null;
      return found;
    };
    const prevMat = getDealerHoleMat();
    const prevMap = prevMat?.map ?? null;
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard, revealCard],
        dealerCardCount: 2,
        dealerHoleHidden: false,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    const nextMat = getDealerHoleMat();
    expect(nextMat?.map).not.toBeNull();
    expect(nextMat?.emissiveMap).toBe(nextMat?.map);
    expect(nextMat?.map).not.toBe(prevMap);
    cardsCtrl.dispose();
    textures.dispose();

    // 4. customActors early-return attaches only the prototype mesh with zero extra bust materials
    const protoMat = new MeshStandardMaterial();
    const customProto = new Group();
    customProto.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), protoMat));
    const customRig = buildProceduralSeatActor(
      { ...DEFAULT_AVATAR_CONFIG, base: "base-noir-panther" },
      {
        cardBackUrl: "/themes/cards/backs/talo-gold-filigree.jpg",
        handCount: 0,
        seed: 1,
        glbAssets: {
          clubChair: null,
          characterBust: null,
          headHuman: null,
          headFox: null,
          headDoberman: null,
          headPanther: null,
          hairStyles: null,
          loungeRoom: null,
          fpHands: null,
          customActors: { "base-noir-panther": customProto }
        }
      }
    );
    const attachedMats = new Set<unknown>();
    customRig.root.traverse((o) => {
      if (o instanceof Mesh) attachedMats.add(o.material);
    });
    expect(attachedMats.size).toBe(1);
    customRig.dispose();
    customProto.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        if (o.material instanceof MeshStandardMaterial) o.material.dispose();
      }
    });

    // 5. LoungeSeatOverlay Escape stops propagation & wires aria-controls -> dialog id
    let outerEscapeFired = false;
    const outerListener = (e: KeyboardEvent) => {
      if (e.key === "Escape") outerEscapeFired = true;
    };
    window.addEventListener("keydown", outerListener);
    const { unmount } = render(
      <LoungeSeatOverlay
        fallbackMode
        registerPillRef={() => {}}
        seats={[
          {
            id: "esc-test",
            displayName: "Bot Vega",
            avatar: DEFAULT_AVATAR_CONFIG,
            isCurrentTurn: false,
            primaryMetric: "500",
            handCount: 2,
            secondarySummary: "Stack 500"
          }
        ]}
      />
    );
    const triggerBtn = screen.getByRole("button", { name: /Bot Vega/i });
    fireEvent.click(triggerBtn);
    const dlg = screen.getByRole("dialog", { name: "Bot Vega details" });
    expect(triggerBtn.getAttribute("aria-controls")).toBe(dlg.id);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Bot Vega details" })).toBeNull();
    expect(outerEscapeFired).toBe(false);
    window.removeEventListener("keydown", outerListener);
    unmount();

    // 6. LoungeTableStage renders bottomDockSlot & pokerHudSlot and hides both in Self View
    const stageNormal = render(
      <LoungeTableStage
        feltId="obsidian-gold"
        cardBackId="talo-gold-filigree"
        seats={[]}
        pokerHudSlot={<div>FLOP HUD SLOT</div>}
        bottomDockSlot={<div>UNIFIED DOCK SLOT</div>}
      />
    );
    expect(screen.getByText("FLOP HUD SLOT")).toBeInTheDocument();
    expect(screen.getByText("UNIFIED DOCK SLOT")).toBeInTheDocument();
    stageNormal.unmount();

    render(
      <LoungeTableStage
        feltId="obsidian-gold"
        cardBackId="talo-gold-filigree"
        isSelfView
        seats={[]}
        pokerHudSlot={<div>FLOP HUD SLOT</div>}
        bottomDockSlot={<div>UNIFIED DOCK SLOT</div>}
      />
    );
    expect(screen.queryByText("FLOP HUD SLOT")).toBeNull();
    expect(screen.queryByText("UNIFIED DOCK SLOT")).toBeNull();
  });

  it("verifies v10 chair clearance, radial BJ alignment, wider 6P spread, clamped FP fan grip, dealer ARIA, and lazy hole-card textures", () => {
    // 1. Blackjack chairs align radially with cards, chairOffset === -0.16, clear outside rail
    const bj2 = get3DSeatPlacements(2, { mode: "blackjack" });
    for (const p of bj2) {
      expect(p.chairOffset).toBe(-0.16);
      const normDist = Math.hypot(p.x / 2.05, p.z / 1.38);
      expect(normDist).toBeGreaterThanOrEqual(1.23);
      const diff = Math.abs(
        (((p.yawRad - (p.cardYawRad + Math.PI) + 3 * Math.PI) % (2 * Math.PI)) -
          Math.PI)
      );
      expect(diff).toBeLessThan(0.05);
    }

    // 2. 6P Hold'em (5 opponents) evenly spread >= 47° & community cards pulled back cleanly
    const p5 = get3DSeatPlacements(5);
    const angles = p5.map((p) =>
      Math.atan2(-p.z / 1.38, p.x / 2.05) * (180 / Math.PI)
    );
    for (let i = 0; i < angles.length - 1; i++) {
      const delta = ((angles[i]! - angles[i + 1]! + 540) % 360) - 180;
      expect(delta).toBeGreaterThanOrEqual(47);
    }
    expect(POKER_COMMUNITY_SLOTS[0]!.z).toBeLessThanOrEqual(0.05);
    expect(POKER_HUD_ANCHOR.z).toBeLessThan(POKER_COMMUNITY_SLOTS[0]!.z);

    // 3. FP grip clamps cleanly for c=0, 1, 2, 13, 24, 27, NaN
    const fp = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fp.setMode("hold_cards");
    fp.setHeldCards([], "classic-ivory", 4);
    const measureGrip = (n: number) => {
      fp.setFanCardCount(n);
      fp.update(0.016, 0, true);
      const x = Math.abs(fp.group.children[0]!.position.x);
      expect(Number.isFinite(x)).toBe(true);
      expect(fp.group.children[1]!.position.x).toBeCloseTo(x, 4);
      return x;
    };
    const g0 = measureGrip(0);
    const g1 = measureGrip(1);
    const g2 = measureGrip(2);
    const g13 = measureGrip(13);
    const g24 = measureGrip(24);
    const g27 = measureGrip(27);
    const gNaN = measureGrip(Number.NaN);
    expect(g0).toBeLessThanOrEqual(g1);
    expect(g2).toBeGreaterThan(g1);
    expect(g13).toBeGreaterThan(g2);
    expect(g24).toBeGreaterThan(g13);
    expect(g27).toBeCloseTo(g24, 5);
    expect(gNaN).toBeCloseTo(g0, 5);
    fp.dispose();

    // 4. House Dealer pill renders as a non-interactive badge (no button, no dangling ARIA)
    const dealerView = render(
      <LoungeSeatOverlay
        fallbackMode
        registerPillRef={() => {}}
        seats={[
          {
            id: "house-dealer",
            displayName: "House Dealer",
            avatar: DEFAULT_AVATAR_CONFIG,
            isDealer: true,
            isCurrentTurn: false,
            primaryMetric: "9",
            handCount: 2,
            secondarySummary: "Dealer"
          }
        ]}
      />
    );
    expect(screen.queryByRole("button", { name: /House Dealer/i })).toBeNull();
    expect(screen.getByText(/House Dealer/i)).toBeInTheDocument();
    dealerView.unmount();

    // 5. Face-down synthetic bj:dealer:slot-hole skips face texture until in-place reveal
    const textures = createProceduralTextureSet();
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg",
      textures
    );
    const upCard = {
      instanceId: "d10-up",
      templateId: "9_hearts",
      name: "9 of Hearts",
      rank: "9",
      rankValue: 9,
      suit: "hearts" as const,
      color: "red",
      tags: [],
      effects: []
    };
    const holeCard = {
      instanceId: "d10-hole",
      templateId: "Q_diamonds",
      name: "Queen of Diamonds",
      rank: "Q",
      rankValue: 12,
      suit: "diamonds" as const,
      color: "red",
      tags: [],
      effects: []
    };
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard],
        dealerCardCount: 2,
        dealerHoleHidden: true,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    const getHoleMat = () => {
      const mats: MeshStandardMaterial[] = [];
      cardsCtrl.group.traverse((o) => {
        if (o instanceof Mesh && Array.isArray(o.material)) {
          const m = o.material[2];
          if (m instanceof MeshStandardMaterial) mats.push(m);
        }
      });
      return mats[1] ?? null;
    };
    const holeMatBefore = getHoleMat();
    expect(holeMatBefore).not.toBeNull();
    expect(holeMatBefore?.map).toBeNull();
    cardsCtrl.updateSpec(
      {
        mode: "blackjack",
        dealerCards: [upCard, holeCard],
        dealerCardCount: 2,
        dealerHoleHidden: false,
        seatHands: [],
        viewerHands: []
      },
      { cardAnchorBySeatId: new Map(), seatOriginBySeatId: new Map() },
      true
    );
    const holeMatAfter = getHoleMat();
    // v12 swaps synthetic face-down material from `backMat` -> real `faceMat` on reveal (zero white slab flash!)
    expect(holeMatAfter).not.toBe(holeMatBefore);
    expect(holeMatAfter?.map).not.toBeNull();
    expect(holeMatAfter?.emissiveMap).toBe(holeMatAfter?.map);
    expect(holeMatAfter?.emissiveIntensity).toBeCloseTo(0.14, 3);
    cardsCtrl.dispose();
    textures.dispose();
  });

  it("verifies v11 lazy setCardFaceId, Poker bet clearance, multi-color stacks, BJ camera, minimalist Color Rush 3D, and FP chip trick", () => {
    // 1. Dedicated Blackjack zoomed-out camera & Poker viewer bet clears community cards
    expect(getCameraConfigForSeatCount(2, "blackjack")).toBe(
      LOUNGE_BLACKJACK_CAMERA_CONFIG
    );
    expect(LOUNGE_BLACKJACK_CAMERA_CONFIG.fov).toBeGreaterThanOrEqual(44);
    expect(POKER_VIEWER_BET_ANCHOR.z - POKER_COMMUNITY_SLOTS[0]!.z).toBeGreaterThanOrEqual(0.5);

    // 2. Multi-color bankroll stacks spread across multiple columns
    const textures = createProceduralTextureSet();
    const chipsCtrl = createLoungeTableChipsController(textures, 4);
    chipsCtrl.setStaticStacks([
      { id: "stack:v", anchor: { x: 0.7, z: 0.8 }, amount: 1000, kind: "bankroll" }
    ]);
    let chipMeshCount = 0;
    chipsCtrl.group.traverse((o) => {
      const inst = o as {
        isInstancedMesh?: boolean;
        count?: number;
        geometry?: { type?: string };
      };
      if (inst.isInstancedMesh && inst.geometry?.type === "CylinderGeometry") {
        chipMeshCount += inst.count ?? 0;
      }
    });
    expect(chipMeshCount).toBeGreaterThanOrEqual(10);
    chipsCtrl.dispose();

    // 3. setCardFaceId() skips synthetic face-down placeholders (keeps map === null)
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg",
      textures
    );
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        communityCards: [],
        winningCardIds: new Set(),
        activeHoleSeats: [{ seatId: "p-active", isPeeking: true }],
        revealedHands: []
      },
      {
        cardAnchorBySeatId: new Map([["p-active", { x: 0, z: -0.6 }]]),
        seatOriginBySeatId: new Map([["p-active", { x: 0, z: -1.6 }]])
      },
      true
    );
    cardsCtrl.setCardFaceId("royal-gilded");
    let foundSyntheticWithMap = false;
    cardsCtrl.group.traverse((o) => {
      if (o instanceof Mesh && Array.isArray(o.material)) {
        const m = o.material[2];
        if (m instanceof MeshStandardMaterial && m.map !== null) {
          foundSyntheticWithMap = true;
        }
      }
    });
    expect(foundSyntheticWithMap).toBe(false);
    cardsCtrl.dispose();
    textures.dispose();

    // 4. First-person chip trick triggers & disposes cleanly
    const fp = createFirstPersonHandsRig(DEFAULT_AVATAR_CONFIG);
    fp.setMode("table_rest");
    fp.triggerChipTrick();
    fp.update(0.15, 0.2, false);
    fp.dispose();

    // 5. Minimalist Color Rush compact3dMode omits color pill, Draw count text, and last-played text
    const topCard = {
      instanceId: "cr-top",
      templateId: "red_5",
      name: "Red 5",
      rank: "5",
      rankValue: 5,
      suit: null,
      color: "red",
      tags: [],
      effects: []
    };
    render(
      <CenterPile
        state={{
          matchId: "m-cr",
          presetId: "color_rush",
          roundNumber: 1,
          turnNumber: 1,
          phase: "playing",
          viewerPlayerId: "p1",
          currentTurnPlayerId: "p1",
          direction: 1,
          players: [
            {
              playerId: "p1",
              displayName: "Alper",
              score: 0,
              handCount: 5,
              hasPassed: false,
              finishedPlacement: null,
              teamId: null,
              seatIndex: 0,
              roundPlacements: []
            }
          ],
          viewerHand: [],
          activeTrick: { plays: [], combo: null, lastPlayedBy: null, passedPlayerIds: [] },
          topPlayCard: topCard,
          activeColor: "red",
          activeSuit: null,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          drawPileCount: 61,
          pendingExchanges: [],
          teams: []
        } as unknown as Parameters<typeof CenterPile>[0]["state"]}
        definition={
          {
            playRules: { mode: "match_top" },
            zones: { drawPile: { enabled: true } }
          } as Parameters<typeof CenterPile>[0]["definition"]
        }
        recentEvents={[]}
        isViewerTurn
        compact3dMode
        onDrawCard={() => {}}
      />
    );
    expect(screen.queryByText(/Draw \(61\)/i)).toBeNull();
    expect(screen.queryByText(/^red$/i)).toBeNull();
  });

  it("v12: places Poker opponent bets inside hole cards with lateral bankrolls & InstancedMesh chips", () => {
    const seats = get3DSeatPlacements(5, { mode: "standard" });
    expect(seats).toHaveLength(5);
    for (const s of seats) {
      const betR = Math.hypot(s.betX, s.betZ);
      const cardR = Math.hypot(s.cardX, s.cardZ);
      expect(betR).toBeLessThan(cardR);
      const cardAng = Math.atan2(-s.cardZ, s.cardX);
      const chipAng = Math.atan2(-s.chipZ, s.chipX);
      expect(Math.abs(Math.sin(chipAng - cardAng))).toBeGreaterThan(0.1);
    }

    const ctrl = createLoungeTableChipsController();
    ctrl.setStaticStacks([
      { id: "stack:p1", anchor: { x: -1.1, z: -0.2 }, amount: 1000, kind: "bankroll", yaw: 0.4 },
      { id: "stack:p2", anchor: { x: 1.1, z: -0.2 }, amount: 900, kind: "bankroll", yaw: -0.4 }
    ]);
    let instCount = 0;
    ctrl.group.traverse((obj) => {
      if ((obj as { isInstancedMesh?: boolean }).isInstancedMesh) {
        instCount += 1;
      }
    });
    expect(instCount).toBe(6); // 5 chip denoms + 1 shadow InstancedMesh
    ctrl.dispose();
  });

  it("v12: binds backMat to synthetic face-down cards & lifts tall-eared nameplate anchors", () => {
    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/backs/talo-gold-filigree.jpg"
    );
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        communityCards: [],
        winningCardIds: new Set(),
        revealedHands: [],
        foldedSeats: [{ seatId: "p2" }]
      },
      {
        cardAnchorBySeatId: new Map([["p2", { x: 0.8, z: -0.4 }]]),
        seatOriginBySeatId: new Map([["p2", { x: 1.6, z: -0.8 }]]),
        seatYawBySeatId: new Map([["p2", -0.8]])
      },
      true
    );
    let checked = 0;
    cardsCtrl.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6) {
        // top (index 2) and bottom (index 3) share identical card-back material!
        expect(mesh.material[2]).toBe(mesh.material[3]);
        checked += 1;
      }
    });
    expect(checked).toBe(2);
    cardsCtrl.dispose();

    const fox = buildProceduralSeatActor(
      {
        base: "base-noir-fox",
        outfit: "outfit-emerald-jacket",
        hair: "hair-none",
        eyewear: "eyewear-gold-rounds",
        jewelry: "jewelry-none"
      },
      {
        cardBackUrl: "/themes/backs/talo-gold-filigree.jpg",
        handCount: 0,
        seed: 1.2
      }
    );
    expect(fox.nameplateAnchor.position.y).toBeGreaterThanOrEqual(1.55);
    fox.dispose();
  });

  it("v12: renders Color Rush Wild dot pill only when Wild overrides color & removes dead bjCardSlotsGroup", () => {
    const table = createLoungeTable("/themes/felts/obsidian-gold.jpg");
    expect(typeof table.setWildColorHex).toBe("function");
    table.setWildColorHex(0x2563eb);
    table.setWildColorHex(null);
    table.dispose();

    render(
      <CenterPile
        state={{
          matchId: "m-cr-wild",
          presetId: "color_rush",
          roundNumber: 1,
          turnNumber: 2,
          phase: "playing",
          viewerPlayerId: "p1",
          currentTurnPlayerId: "p1",
          direction: 1,
          players: [
            {
              playerId: "p1",
              displayName: "Alper",
              score: 0,
              handCount: 4,
              hasPassed: false,
              finishedPlacement: null,
              teamId: null,
              seatIndex: 0,
              roundPlacements: []
            }
          ],
          viewerHand: [],
          activeTrick: { plays: [], combo: null, lastPlayedBy: null, passedPlayerIds: [] },
          topPlayCard: {
            instanceId: "w1",
            templateId: "wild_1",
            name: "Wild",
            rank: "W",
            rankValue: 20,
            suit: null,
            color: null,
            tags: [],
            effects: [{ type: "wild" }]
          },
          activeColor: "blue",
          activeSuit: null,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          drawPileCount: 55,
          pendingExchanges: [],
          teams: []
        } as unknown as Parameters<typeof CenterPile>[0]["state"]}
        definition={
          {
            playRules: { mode: "match_top" },
            zones: { drawPile: { enabled: true } }
          } as Parameters<typeof CenterPile>[0]["definition"]
        }
        recentEvents={[]}
        isViewerTurn
        compact3dMode
        onDrawCard={() => {}}
      />
    );
    expect(screen.getByTestId("wild-active-color-dot")).toBeTruthy();
    expect(screen.getByLabelText(/Active Wild color: blue/i)).toBeTruthy();
  });

  it("v13: scales Poker cards smaller, stacks folded cards in central Muck Pile cleared on roundKey change, clears BJ chip tray, and disables frustum culling on bankroll InstancedMesh", () => {
    expect(POKER_CARD_SCALE).toBeLessThan(0.9);
    expect(DEALER_CARD_ANCHOR.z).toBeGreaterThanOrEqual(-0.56);

    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/backs/talo-gold-filigree.jpg"
    );
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        roundKey: "m1:1",
        communityCards: [],
        winningCardIds: new Set(),
        revealedHands: [],
        foldedSeats: [{ seatId: "p2" }, { seatId: "viewer" }]
      },
      {
        cardAnchorBySeatId: new Map([["p2", { x: 0.8, z: -0.4 }]]),
        seatOriginBySeatId: new Map([["p2", { x: 1.6, z: -0.8 }]]),
        seatYawBySeatId: new Map([["p2", -0.8]])
      },
      true
    );

    const muckPositions: Array<{ x: number; z: number; sx: number }> = [];
    cardsCtrl.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6 && obj.parent) {
        muckPositions.push({
          x: obj.parent.position.x,
          z: obj.parent.position.z,
          sx: obj.parent.scale.x
        });
      }
    });
    expect(muckPositions).toHaveLength(4);
    for (const p of muckPositions) {
      expect(Math.hypot(p.x - POKER_MUCK_ANCHOR.x, p.z - POKER_MUCK_ANCHOR.z)).toBeLessThan(0.2);
      expect(p.sx).toBeCloseTo(POKER_CARD_SCALE, 2);
    }

    // New roundKey clears the old Muck Pile cleanly
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        roundKey: "m1:2",
        communityCards: [],
        winningCardIds: new Set(),
        revealedHands: [],
        foldedSeats: []
      },
      {
        cardAnchorBySeatId: new Map(),
        seatOriginBySeatId: new Map(),
        seatYawBySeatId: new Map()
      },
      true
    );
    let remaining = 0;
    cardsCtrl.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6) {
        remaining += 1;
      }
    });
    expect(remaining).toBe(0);
    cardsCtrl.dispose();

    const chipsCtrl = createLoungeTableChipsController();
    let culledCount = 0;
    chipsCtrl.group.traverse((obj) => {
      if ((obj as { isInstancedMesh?: boolean }).isInstancedMesh && obj.frustumCulled) {
        culledCount += 1;
      }
    });
    expect(culledCount).toBe(0);
    chipsCtrl.dispose();
  });

  it("v14: auto-selects balanced table for 5+ players & sweeps viewer hole cards UP toward player on peek", () => {
    expect(getAutoTableScaleForSeatCount(1)).toBe("compact");
    expect(getAutoTableScaleForSeatCount(3)).toBe("compact");
    expect(getAutoTableScaleForSeatCount(4)).toBe("balanced");
    expect(getAutoTableScaleForSeatCount(5)).toBe("balanced");

    const cardsCtrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/backs/talo-gold-filigree.jpg"
    );
    const hole = [
      {
        instanceId: "h1",
        templateId: "S_A",
        name: "Ace of Spades",
        rank: "A",
        rankValue: 14,
        suit: "spades" as const,
        color: "black",
        tags: [],
        effects: []
      },
      {
        instanceId: "h2",
        templateId: "H_K",
        name: "King of Hearts",
        rank: "K",
        rankValue: 13,
        suit: "hearts" as const,
        color: "red",
        tags: [],
        effects: []
      }
    ];
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        roundKey: "m1:1",
        communityCards: [],
        winningCardIds: new Set(),
        viewerHoleCards: hole,
        revealedHands: [],
        foldedSeats: []
      },
      {
        cardAnchorBySeatId: new Map(),
        seatOriginBySeatId: new Map()
      },
      false
    );
    // Snap down, then trigger peek (viewerHoleCards becomes [])
    cardsCtrl.tick(1.0, false);
    cardsCtrl.updateSpec(
      {
        mode: "poker",
        roundKey: "m1:1",
        communityCards: [],
        winningCardIds: new Set(),
        viewerHoleCards: [],
        viewerIsPeeking: true,
        revealedHands: [],
        foldedSeats: []
      },
      {
        cardAnchorBySeatId: new Map(),
        seatOriginBySeatId: new Map()
      },
      false
    );
    // Halfway through 0.22s pickup animation, cards must move UP & TOWARD viewer (Z increases, Y rises, NOT left!)
    cardsCtrl.tick(0.11, false);
    let picked = 0;
    cardsCtrl.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6 && obj.parent) {
        expect(obj.parent.position.y).toBeGreaterThan(0.1);
        expect(obj.parent.position.z).toBeGreaterThan(0.8);
        expect(obj.parent.position.x).toBeGreaterThan(-0.8);
        picked += 1;
      }
    });
    expect(picked).toBe(2);
    cardsCtrl.dispose();
  });

  it("v14: hovering Chip Trick in Poker does NOT trigger hover-peek (only hovering Peek button does)", () => {
    render(
      <PokerTable
        state={{
          matchId: "m-pk-hover",
          presetId: "texas_holdem",
          roundNumber: 1,
          turnNumber: 1,
          phase: "playing",
          viewerPlayerId: "p1",
          currentTurnPlayerId: "p1",
          direction: 1,
          players: [
            {
              playerId: "p1",
              displayName: "Alper",
              score: 0,
              handCount: 2,
              hasPassed: false,
              finishedPlacement: null,
              teamId: null,
              seatIndex: 0,
              roundPlacements: []
            },
            {
              playerId: "p2",
              displayName: "Bot Nova",
              score: 0,
              handCount: 2,
              hasPassed: false,
              finishedPlacement: null,
              teamId: null,
              seatIndex: 1,
              roundPlacements: []
            }
          ],
          viewerHand: [
            {
              instanceId: "c1",
              templateId: "S_A",
              name: "Ace of Spades",
              rank: "A",
              rankValue: 14,
              suit: "spades",
              color: "black",
              tags: [],
              effects: []
            }
          ],
          activeTrick: { plays: [], combo: null, lastPlayedBy: null, passedPlayerIds: [] },
          topPlayCard: null,
          activeColor: null,
          activeSuit: null,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          drawPileCount: 40,
          pendingExchanges: [],
          teams: [],
          casino: {
            pot: 30,
            seats: [
              { playerId: "p1", chips: 980, currentBet: 20, totalBetThisHand: 20, isEliminated: false, lastAction: null },
              { playerId: "p2", chips: 990, currentBet: 10, totalBetThisHand: 10, isEliminated: false, lastAction: null }
            ],
            settlement: null,
            endAfterCurrentHand: false,
            poker: {
              streetName: "PRE-FLOP",
              communityCards: [],
              dealerButtonIndex: 0,
              smallBlindPlayerId: "p2",
              bigBlindPlayerId: "p1",
              smallBlind: 10,
              bigBlind: 20,
              currentSmallBlind: 10,
              currentBigBlind: 20,
              currentBetToMatch: 20,
              minRaiseDelta: 20,
              potTotal: 30,
              pots: [{ amount: 30, eligiblePlayerIds: ["p1", "p2"] }],
              foldedPlayerIds: [],
              allInPlayerIds: [],
              actedPlayerIdsThisStreet: [],
              lastFullBetToMatch: 20,
              revealedHands: {},
              startingChips: 1000,
              buyInPolicy: "fixed",
              buyInBoundsByPlayer: {}
            }
          }
        } as unknown as Parameters<typeof PokerTable>[0]["state"]}
        room={null}
        isSubmitting={false}
        tableViewMode="lounge-3d"
        onSubmitIntent={async () => true}
      />
    );
    const chipTrickBtn = screen.getByRole("button", { name: /chip trick/i });
    const peekBtn = screen.getByRole("button", { name: /peek hole cards/i });
    fireEvent.pointerEnter(chipTrickBtn);
    expect(peekBtn.textContent).toBe("Peek");
    fireEvent.pointerEnter(peekBtn);
    expect(peekBtn.textContent).toBe("Pin");
    fireEvent.pointerLeave(peekBtn);
    expect(peekBtn.textContent).toBe("Peek");
  });

  it("v15: decomposeBankrollColumns scales column count and total chips monotonically with stack size", () => {
    const sum = (amt: number) =>
      decomposeBankrollColumns(amt).reduce((acc, col) => acc + col.rows, 0);
    expect(decomposeBankrollColumns(0)).toEqual([]);
    expect(decomposeBankrollColumns(30)).toHaveLength(1);
    expect(decomposeBankrollColumns(120)).toHaveLength(2);
    expect(decomposeBankrollColumns(400)).toHaveLength(3);
    expect(decomposeBankrollColumns(1000)).toHaveLength(4);
    expect(decomposeBankrollColumns(2500)).toHaveLength(5);
    expect(decomposeBankrollColumns(5000)).toHaveLength(5);

    const tiers = [0, 30, 120, 400, 1000, 2500, 5000];
    for (let i = 1; i < tiers.length; i++) {
      expect(sum(tiers[i]!)).toBeGreaterThan(sum(tiers[i - 1]!));
    }
  });

  it("v15: standard 5-player (4-opponent) camera uses LOUNGE_WIDE_CAMERA_CONFIG matching auto-balanced threshold", () => {
    expect(getCameraConfigForSeatCount(3, "standard")).toBe(LOUNGE_CAMERA_CONFIG);
    expect(getCameraConfigForSeatCount(4, "standard")).toBe(LOUNGE_WIDE_CAMERA_CONFIG);
    expect(getAutoTableScaleForSeatCount(4)).toBe("balanced");
  });

  it("v15: pk:viewer-down sweeps upward only when viewerIsPeeking is true (not on fold/showdown)", () => {
    const sampleCard = {
      instanceId: "h1",
      templateId: "H_A",
      name: "Ace of Hearts",
      rank: "A",
      rankValue: 14,
      suit: "hearts" as const,
      color: "red" as const,
      tags: [],
      effects: []
    };
    const seats = {
      cardAnchorBySeatId: new Map(),
      seatOriginBySeatId: new Map(),
      seatYawBySeatId: new Map()
    };

    // Case 1: entering peek -> sweeps UP toward player
    const ctrlPeek = createLoungeTableCardsController("classic-ivory", "/themes/cards/backs/talo-gold-filigree.webp");
    ctrlPeek.updateSpec(
      { mode: "poker", roundKey: "m1:1", communityCards: [], winningCardIds: new Set(), viewerHoleCards: [sampleCard], viewerIsPeeking: false, revealedHands: [] },
      seats,
      false
    );
    ctrlPeek.updateSpec(
      { mode: "poker", roundKey: "m1:1", communityCards: [], winningCardIds: new Set(), viewerHoleCards: [], viewerIsPeeking: true, revealedHands: [] },
      seats,
      false
    );
    ctrlPeek.tick(0.2, false);
    let peekY = 0;
    ctrlPeek.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6 && obj.parent) {
        peekY = obj.parent.position.y;
      }
    });
    expect(peekY).toBeGreaterThan(0.15);
    ctrlPeek.dispose();

    // Case 2: fold/showdown (viewerIsPeeking false) -> does NOT sweep up toward player's face
    const ctrlFold = createLoungeTableCardsController("classic-ivory", "/themes/cards/backs/talo-gold-filigree.webp");
    ctrlFold.updateSpec(
      { mode: "poker", roundKey: "m1:1", communityCards: [], winningCardIds: new Set(), viewerHoleCards: [sampleCard], viewerIsPeeking: false, revealedHands: [] },
      seats,
      false
    );
    ctrlFold.updateSpec(
      { mode: "poker", roundKey: "m1:1", communityCards: [], winningCardIds: new Set(), viewerHoleCards: [], viewerIsPeeking: false, revealedHands: [] },
      seats,
      false
    );
    ctrlFold.tick(0.2, false);
    let foldY = 0;
    let foldX = 0;
    ctrlFold.group.traverse((obj) => {
      const mesh = obj as { isMesh?: boolean; material?: unknown[] };
      if (mesh.isMesh && Array.isArray(mesh.material) && mesh.material.length === 6 && obj.parent) {
        foldY = obj.parent.position.y;
        foldX = obj.parent.position.x;
      }
    });
    expect(foldY).toBeLessThan(0.15);
    expect(foldX).toBeLessThan(-0.3);
    ctrlFold.dispose();
  });

  it("v15: late RATE_LIMITED peek ack after hover leave does NOT re-emit sendPeekState(true)", () => {
    vi.useFakeTimers();
    const calls: boolean[] = [];
    const callbacks: Array<(() => void) | undefined> = [];
    const origSend = useAppStore.getState().sendPeekState;
    useAppStore.setState({
      sendPeekState: (isPeeking, onRateLimited) => {
        calls.push(isPeeking);
        callbacks.push(onRateLimited);
      }
    });
    try {
      render(
        <PokerTable
          state={{
            matchId: "m-pk-race",
            presetId: "texas_holdem",
            roundNumber: 1,
            turnNumber: 1,
            phase: "playing",
            viewerPlayerId: "p1",
            currentTurnPlayerId: "p1",
            direction: 1,
            players: [
              { playerId: "p1", displayName: "Alper", score: 0, handCount: 2, hasPassed: false, finishedPlacement: null, teamId: null, seatIndex: 0, roundPlacements: [] },
              { playerId: "p2", displayName: "Bot Nova", score: 0, handCount: 2, hasPassed: false, finishedPlacement: null, teamId: null, seatIndex: 1, roundPlacements: [] }
            ],
            viewerHand: [
              { instanceId: "c1", templateId: "S_A", name: "Ace of Spades", rank: "A", rankValue: 14, suit: "spades", color: "black", tags: [], effects: [] }
            ],
            activeTrick: { plays: [], combo: null, lastPlayedBy: null, passedPlayerIds: [] },
            topPlayCard: null,
            activeColor: null,
            activeSuit: null,
            pendingDrawPenalty: 0,
            hasDrawnThisTurn: false,
            drawPileCount: 40,
            pendingExchanges: [],
            teams: [],
            casino: {
              pot: 30,
              seats: [
                { playerId: "p1", chips: 980, currentBet: 20, totalBetThisHand: 20, isEliminated: false, lastAction: null },
                { playerId: "p2", chips: 990, currentBet: 10, totalBetThisHand: 10, isEliminated: false, lastAction: null }
              ],
              settlement: null,
              endAfterCurrentHand: false,
              poker: {
                streetName: "PRE-FLOP",
                communityCards: [],
                dealerButtonIndex: 0,
                smallBlindPlayerId: "p2",
                bigBlindPlayerId: "p1",
                smallBlind: 10,
                bigBlind: 20,
                currentSmallBlind: 10,
                currentBigBlind: 20,
                currentBetToMatch: 20,
                minRaiseDelta: 20,
                potTotal: 30,
                pots: [{ amount: 30, eligiblePlayerIds: ["p1", "p2"] }],
                foldedPlayerIds: [],
                allInPlayerIds: [],
                actedPlayerIdsThisStreet: [],
                lastFullBetToMatch: 20,
                revealedHands: {},
                startingChips: 1000,
                buyInPolicy: "fixed",
                buyInBoundsByPlayer: {}
              }
            }
          } as unknown as Parameters<typeof PokerTable>[0]["state"]}
          room={null}
          isSubmitting={false}
          tableViewMode="lounge-3d"
          onSubmitIntent={async () => true}
        />
      );
      const peekBtn = screen.getByRole("button", { name: /peek hole cards/i });
      fireEvent.pointerEnter(peekBtn);
      const trueIdx = calls.indexOf(true);
      expect(trueIdx).toBeGreaterThanOrEqual(0);
      fireEvent.pointerLeave(peekBtn);
      // Late RATE_LIMITED ack for the earlier true arrives after leave
      act(() => {
        callbacks[trueIdx]?.();
        vi.advanceTimersByTime(500);
      });
      const afterLeaveCalls = calls.slice(trueIdx + 1);
      expect(afterLeaveCalls).not.toContain(true);
    } finally {
      useAppStore.setState({ sendPeekState: origSend });
      vi.useRealTimers();
    }
  });

  it("v15: zero stale .jpg theme URLs remain in table-cards.ts or Avatar3DPreview.tsx", () => {
    const cardsSrc = readFileSync(
      resolve(process.cwd(), "src/components/lounge3d/table-cards.ts"),
      "utf8"
    );
    const previewSrc = readFileSync(
      resolve(process.cwd(), "src/components/lounge3d/Avatar3DPreview.tsx"),
      "utf8"
    );
    expect(cardsSrc).not.toContain(".jpg");
    expect(previewSrc).not.toContain(".jpg");
  });

  it("v17: zooms IN on short wide mobile landscape, supports ActionBar embedded sort controls, and hides permanent center Hold'em pills behind hover-pot & Info toggle", () => {
    // 1. Short wide mobile landscape zooms IN to trim side walls & enlarge characters/cards
    const landscapeCam = computeResponsiveCameraConfig(LOUNGE_CAMERA_CONFIG, 2.6, {
      opponentCount: 5,
      isShortLandscape: true
    });
    expect(landscapeCam.position[2]).toBeLessThan(LOUNGE_CAMERA_CONFIG.position[2]);
    expect(landscapeCam.fov).toBeLessThan(LOUNGE_CAMERA_CONFIG.fov);

    // 2. ActionBar embeddedSortControls renders inline sort pills & fires callbacks
    const onSort = vi.fn();
    render(
      <ActionBar
        embedded3d
        state={{
          matchId: "m-sort",
          presetId: "murlan",
          presetName: "Murlan",
          phase: "playing",
          roundNumber: 1,
          totalRounds: 3,
          turnNumber: 1,
          direction: 1,
          currentTurnPlayerId: "p1",
          viewerPlayerId: "p1",
          viewerHand: [],
          players: [
            { playerId: "p1", displayName: "You", seatIndex: 0, handCount: 5, score: 0, hasPassed: false, finishedPlacement: null, roundPlacements: [], isActive: true, teamId: null }
          ],
          activeTrick: { plays: [], combo: null, leadPlayerId: null, passCount: 0 },
          topPlayCard: null,
          activeSuit: null,
          activeColor: null,
          drawPileCount: 0,
          discardPileCount: 0,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          pendingExchanges: [],
          scoringMode: "points",
          sessionEndMode: "rounds",
          teams: []
        } as unknown as Parameters<typeof ActionBar>[0]["state"]}
        definition={null}
        selectedCount={2}
        isSubmitting={false}
        embeddedSortControls={{
          sortMode: "rank_asc",
          colorOnly: false,
          onChangeSortMode: onSort,
          onClearSelection: () => {}
        }}
        onPlay={() => {}}
        onPass={() => {}}
        onDraw={() => {}}
      />
    );
    expect(screen.getByTestId("actionbar-sort-controls")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suit" }));
    expect(onSort).toHaveBeenCalledWith("suit");

    // 3. 3D PokerTable hides permanent Blinds/Pot pills until Info toggle or pot chip hover/click
    render(
      <PokerTable
        state={{
          matchId: "m-pk-clean",
          presetId: "texas_holdem",
          presetName: "Texas Hold'em",
          phase: "playing",
          roundNumber: 1,
          totalRounds: 10,
          turnNumber: 1,
          direction: 1,
          currentTurnPlayerId: "p1",
          viewerPlayerId: "p1",
          viewerHand: [],
          players: [
            { playerId: "p1", displayName: "You", seatIndex: 0, handCount: 2, score: 0, hasPassed: false, finishedPlacement: null, roundPlacements: [], isActive: true, teamId: null },
            { playerId: "p2", displayName: "Bot Nova", seatIndex: 1, handCount: 2, score: 0, hasPassed: false, finishedPlacement: null, roundPlacements: [], isActive: true, teamId: null }
          ],
          activeTrick: { plays: [], combo: null, leadPlayerId: null, passCount: 0 },
          topPlayCard: null,
          activeSuit: null,
          activeColor: null,
          pendingDrawPenalty: 0,
          hasDrawnThisTurn: false,
          drawPileCount: 40,
          pendingExchanges: [],
          teams: [],
          casino: {
            pot: 50,
            seats: [
              { playerId: "p1", chips: 980, currentBet: 20, totalBetThisHand: 20, isEliminated: false, lastAction: null },
              { playerId: "p2", chips: 970, currentBet: 30, totalBetThisHand: 30, isEliminated: false, lastAction: null }
            ],
            settlement: null,
            endAfterCurrentHand: false,
            poker: {
              format: "cash",
              streetName: "PRE-FLOP",
              communityCards: [],
              dealerButtonIndex: 0,
              smallBlindPlayerId: "p2",
              bigBlindPlayerId: "p1",
              smallBlind: 10,
              bigBlind: 20,
              currentSmallBlind: 10,
              currentBigBlind: 20,
              currentAnte: 0,
              blindLevelIndex: 0,
              handsUntilNextBlindLevel: null,
              currentBetToMatch: 30,
              minRaiseDelta: 20,
              potTotal: 50,
              pots: [{ amount: 50, eligiblePlayerIds: ["p1", "p2"] }],
              foldedPlayerIds: [],
              allInPlayerIds: [],
              actedPlayerIdsThisStreet: [],
              lastFullBetToMatch: 30,
              revealedHands: {},
              startingChips: 1000,
              buyInPolicy: "fixed",
              buyInBoundsByPlayer: {}
            }
          }
        } as unknown as Parameters<typeof PokerTable>[0]["state"]}
        room={null}
        isSubmitting={false}
        tableViewMode="lounge-3d"
        onSubmitIntent={async () => true}
      />
    );

    expect(screen.queryByTestId("poker-info-popover")).toBeNull();
    expect(screen.queryByTestId("poker-pot-tooltip")).toBeNull();
    expect(screen.queryByText("Blinds 10/20")).toBeNull();

    // Hovering center pot chips reveals Pot tooltip
    const hotspot = screen.getByTestId("poker-pot-hotspot");
    fireEvent.mouseEnter(hotspot);
    expect(screen.getByTestId("poker-pot-tooltip")).toHaveTextContent("Pot 50");
    fireEvent.mouseLeave(hotspot);
    expect(screen.queryByTestId("poker-pot-tooltip")).toBeNull();

    // Corner Info toggle reveals street, blinds & pot popover
    fireEvent.click(screen.getByTestId("poker-info-toggle"));
    const popover = screen.getByTestId("poker-info-popover");
    expect(popover).toHaveTextContent("PRE-FLOP");
    expect(popover).toHaveTextContent("Blinds 10/20");
    expect(popover).toHaveTextContent("50");
  });
});
