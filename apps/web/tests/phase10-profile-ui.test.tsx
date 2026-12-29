import { MURLAN_PRESET } from "@talo/engine";
import {
  DEFAULT_AVATAR_CONFIG,
  type CosmeticCatalogItem,
  type GuestSession,
  type PresetRecord,
  type PresetSummary,
  type UserProfile
} from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileDrawer } from "../src/components/layout/ProfileDrawer.js";
import { ThemePickerDrawer } from "../src/components/layout/ThemePickerDrawer.js";
import { PresetPreviewModal } from "../src/components/studio/PresetPreviewModal.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { GuestEntryView } from "../src/views/GuestEntryView.js";
import { PresetLibraryView } from "../src/views/PresetLibraryView.js";

const GUEST_SESSION: GuestSession = {
  playerId: "usr_guest",
  displayName: "AlperGuest",
  token: "tok_guest",
  accountKind: "guest",
  username: null,
  role: "user"
};

const SAMPLE_CATALOG: CosmeticCatalogItem[] = [
  {
    id: "obsidian-gold",
    category: "table_felt",
    name: "Obsidian Gold",
    subtitle: "Talo Signature",
    unlockRule: { type: "free" },
    isUnlocked: true,
    progress: null
  },
  {
    id: "midnight-sapphire",
    category: "table_felt",
    name: "Midnight Sapphire",
    subtitle: "Private Salon Navy",
    unlockRule: { type: "registered_account", label: "Free with Account" },
    isUnlocked: false,
    progress: null
  },
  {
    id: "royal-gilded",
    category: "card_face",
    name: "Royal Gilded",
    subtitle: "Illustrated Courts",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 3,
      label: "Win 3 matches"
    },
    isUnlocked: false,
    progress: { current: 1, target: 3 }
  }
];

const SAMPLE_PROFILE: UserProfile = {
  playerId: "usr_guest",
  displayName: "AlperGuest",
  username: null,
  accountKind: "guest",
  role: "user",
  isPublicProfile: false,
  createdAt: "2026-12-19T12:00:00.000Z",
  updatedAt: "2026-12-19T12:00:00.000Z",
  equippedCosmetics: {
    feltId: "obsidian-gold",
    cardBackId: "talo-gold-filigree",
    cardFaceId: "classic-ivory",
    avatarBadge: null,
    avatar: { ...DEFAULT_AVATAR_CONFIG }
  },
  unlockedCosmeticIds: ["obsidian-gold"],
  favoritePresetIds: [],
  virtualBankroll: 1250,
  stats: {
    matchesPlayed: 4,
    wins: 1,
    winRate: 25,
    favoritePresetName: "Murlan"
  }
};

const OWNED_PRESET: PresetSummary = {
  id: "my_remix",
  shareCode: "MINE1234",
  source: "custom",
  name: "My Remix",
  description: "Owned by current player.",
  version: "1.0.0",
  category: "classic",
  minPlayers: 2,
  maxPlayers: 4,
  houseRules: [],
  createdAt: "2026-12-19T12:00:00.000Z",
  updatedAt: "2026-12-19T12:00:00.000Z",
  authorPlayerId: "usr_guest",
  authorDisplayName: "AlperGuest",
  authorUsername: "alperguest",
  likeCount: 0,
  likedByMe: false,
  playCount: 0
};

const OTHER_PRESET: PresetSummary = {
  id: "other_remix",
  shareCode: "OTHR5678",
  source: "custom",
  name: "Other Remix",
  description: "Owned by another player.",
  version: "1.0.0",
  category: "classic",
  minPlayers: 2,
  maxPlayers: 4,
  houseRules: [],
  createdAt: "2026-12-19T12:00:00.000Z",
  updatedAt: "2026-12-19T12:00:00.000Z",
  authorPlayerId: "usr_someone_else",
  authorDisplayName: "Besa",
  authorUsername: "besa",
  likeCount: 0,
  likedByMe: false,
  playCount: 0
};

describe("Phase 10 — Profiles, Auth, Entitlements & Ownership UI", () => {
  beforeEach(() => {
    useAppStore.setState({
      session: null,
      profile: null,
      cosmeticCatalog: [],
      isThemeDrawerOpen: false,
      isProfileDrawerOpen: false,
      authModalMode: null,
      toasts: []
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAppStore.setState({
      session: null,
      profile: null,
      cosmeticCatalog: [],
      isThemeDrawerOpen: false,
      isProfileDrawerOpen: false,
      authModalMode: null,
      toasts: []
    });
  });

  it("GuestEntryView switches cleanly between Guest, Sign In, and Create Account tabs", () => {
    render(<GuestEntryView />);

    expect(
      screen.getByRole("tab", { name: "Play as Guest" })
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Enter Table" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Sign In" }));
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.queryByLabelText("Display Name")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Create Account" }));
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Display Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByText(/Midnight Sapphire/i)).toBeInTheDocument();
  });

  it("ThemePickerDrawer renders lock badges, unlock progress, and triggers Account Upgrade for account-gated items", () => {
    useAppStore.setState({
      session: GUEST_SESSION,
      profile: SAMPLE_PROFILE,
      cosmeticCatalog: SAMPLE_CATALOG,
      isThemeDrawerOpen: true
    });

    render(<ThemePickerDrawer />);

    expect(screen.getByText("Free with Account")).toBeInTheDocument();
    expect(screen.getByText("Win 3 matches (1/3)")).toBeInTheDocument();

    // Clicking locked milestone item shows hint toast and does NOT equip
    fireEvent.click(screen.getByRole("button", { name: /Royal Gilded/i }));
    expect(useAppStore.getState().theme.cardFaceId).toBe("classic-ivory");
    expect(
      useAppStore.getState().toasts.some((t) => t.title.includes("Royal Gilded"))
    ).toBe(true);

    // Clicking locked registered_account item opens upgrade modal
    fireEvent.click(screen.getByRole("button", { name: /Midnight Sapphire/i }));
    expect(useAppStore.getState().authModalMode).toBe("upgrade");
    expect(useAppStore.getState().theme.feltId).toBe("obsidian-gold");
  });

  it("ProfileDrawer shows career stats, unlock progress, and Upgrade Guest Account CTA", () => {
    useAppStore.setState({
      session: GUEST_SESSION,
      profile: SAMPLE_PROFILE,
      cosmeticCatalog: SAMPLE_CATALOG,
      isProfileDrawerOpen: true
    });

    render(<ProfileDrawer />);

    expect(screen.getByText("AlperGuest")).toBeInTheDocument();
    expect(screen.getByText("Guest")).toBeInTheDocument();
    expect(screen.queryByText(/virtual chips/i)).not.toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();
    expect(screen.getByText("Murlan")).toBeInTheDocument();
    expect(screen.getByText("1 / 3 unlocked")).toBeInTheDocument();
    expect(screen.getByText("Win 3 matches (1/3)")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Upgrade Guest Account" })
    );
    expect(useAppStore.getState().authModalMode).toBe("upgrade");
  });

  it("PresetLibraryView and PresetPreviewModal enforce owner vs non-owner Edit/Delete/Clone visibility", () => {
    render(
      <PresetLibraryView
        presetsOverride={[OWNED_PRESET, OTHER_PRESET]}
        currentPlayerIdOverride="usr_guest"
      />
    );

    expect(screen.getByText("Yours")).toBeInTheDocument();
    expect(screen.getByText("AlperGuest")).toBeInTheDocument();
    expect(screen.getByText("Besa")).toBeInTheDocument();

    // Only 1 Edit button and 1 Delete button (for OWNED_PRESET, NOT OTHER_PRESET)
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Delete My Remix" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete Other Remix" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Clone & Remix")).toBeInTheDocument();

    // Preview modal hides Edit Preset for non-owner
    const otherRecord: PresetRecord = {
      ...OTHER_PRESET,
      definition: MURLAN_PRESET
    };
    const { rerender } = render(
      <PresetPreviewModal
        preset={otherRecord}
        currentPlayerId="usr_guest"
        onClose={vi.fn()}
        onHostRoom={vi.fn()}
        onClone={vi.fn()}
        onEdit={vi.fn()}
      />
    );
    expect(
      screen.queryByRole("button", { name: "Edit Preset" })
    ).not.toBeInTheDocument();

    const ownedRecord: PresetRecord = {
      ...OWNED_PRESET,
      definition: MURLAN_PRESET
    };
    rerender(
      <PresetPreviewModal
        preset={ownedRecord}
        currentPlayerId="usr_guest"
        onClose={vi.fn()}
        onHostRoom={vi.fn()}
        onClone={vi.fn()}
        onEdit={vi.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Edit Preset" })
    ).toBeInTheDocument();
  });
});
