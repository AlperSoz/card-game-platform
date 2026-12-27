import type { PresetSummary } from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PresetLibraryView } from "../src/views/PresetLibraryView.js";

const SAMPLE_PRESETS: PresetSummary[] = [
  {
    id: "murlan",
    shareCode: null,
    source: "builtin",
    name: "Murlan",
    description: "Classic 54-card Albanian climbing game.",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6,
    houseRules: [],
    createdAt: null,
    updatedAt: null,
    authorPlayerId: null,
    authorDisplayName: null,
    authorUsername: null,
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  },
  {
    id: "turbo_custom",
    shareCode: "ABCD1234",
    source: "custom",
    name: "Turbo Custom",
    description: "Fast custom variant with wild bombs.",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 4,
    houseRules: [],
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-18T00:00:00.000Z",
    authorPlayerId: null,
    authorDisplayName: null,
    authorUsername: null,
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  }
];

describe("PresetLibraryView", () => {
  it("lists built-in and custom presets, filters, imports share codes, and dispatches CRUD/Host actions", () => {
    const onCreateScratch = vi.fn();
    const onImportCode = vi.fn();
    const onPreviewPreset = vi.fn();
    const onHostPreset = vi.fn();
    const onPlaytestPreset = vi.fn();
    const onClonePreset = vi.fn();
    const onEditPreset = vi.fn();
    const onDeletePreset = vi.fn();

    render(
      <PresetLibraryView
        presetsOverride={SAMPLE_PRESETS}
        onCreateScratch={onCreateScratch}
        onImportCode={onImportCode}
        onPreviewPreset={onPreviewPreset}
        onHostPreset={onHostPreset}
        onPlaytestPreset={onPlaytestPreset}
        onClonePreset={onClonePreset}
        onEditPreset={onEditPreset}
        onDeletePreset={onDeletePreset}
      />
    );

    expect(screen.getByText("Murlan")).toBeInTheDocument();
    expect(screen.getByText("Turbo Custom")).toBeInTheDocument();
    expect(screen.getByText("ABCD1234")).toBeInTheDocument();

    // Filter to Custom only
    fireEvent.click(screen.getByRole("button", { name: "Custom (1)" }));
    expect(screen.queryByText("Murlan")).not.toBeInTheDocument();
    expect(screen.getByText("Turbo Custom")).toBeInTheDocument();

    // Switch back to All
    fireEvent.click(screen.getByRole("button", { name: "All Presets (2)" }));

    // Import by share code
    const codeInput = screen.getByLabelText("Import share code");
    fireEvent.change(codeInput, { target: { value: "abcd1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Import Code" }));
    expect(onImportCode).toHaveBeenCalledWith("ABCD1234");

    // Host, Play vs Bots, Preview, Clone, Edit, Delete
    fireEvent.click(screen.getByRole("button", { name: "Play vs Bots Turbo Custom" }));
    expect(onPlaytestPreset).toHaveBeenCalledWith("turbo_custom", "Turbo Custom");

    fireEvent.click(screen.getByRole("button", { name: "Preview Turbo Custom" }));
    expect(onPreviewPreset).toHaveBeenCalledWith("turbo_custom");

    fireEvent.click(screen.getByRole("button", { name: "Clone Murlan" }));
    expect(onClonePreset).toHaveBeenCalledWith("murlan");

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(onEditPreset).toHaveBeenCalledWith("turbo_custom");

    fireEvent.click(screen.getByRole("button", { name: "Delete Turbo Custom" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onDeletePreset).toHaveBeenCalledWith("turbo_custom");

    fireEvent.click(screen.getByRole("button", { name: "Create from Scratch" }));
    expect(onCreateScratch).toHaveBeenCalledTimes(1);
  });
});
