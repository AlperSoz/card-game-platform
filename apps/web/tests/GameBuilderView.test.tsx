import { MURLAN_PRESET } from "@talo/engine";
import type { PresetRecord } from "@talo/protocol";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { cloneGameDefinition } from "../src/lib/builder-utils.js";
import { GameBuilderView } from "../src/views/GameBuilderView.js";

describe("GameBuilderView", () => {
  it("supports auto-slugged IDs, tab navigation, live schema errors, JSON import, and save share banner", async () => {
    const cloned = cloneGameDefinition(MURLAN_PRESET, new Set());
    const savedRecord: PresetRecord = {
      id: "turbo_murlan_custom",
      shareCode: "TALO9988",
      source: "custom",
      name: "Turbo Murlan Custom",
      description: cloned.meta.description,
      version: "1.0.0",
      category: "classic",
      minPlayers: 2,
      maxPlayers: 6,
      houseRules: cloned.houseRules,
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
      authorPlayerId: null,
      authorDisplayName: null,
      authorUsername: null,
      likeCount: 0,
      likedByMe: false,
      playCount: 0,
      definition: {
        ...cloned,
        meta: {
          ...cloned.meta,
          id: "turbo_murlan_custom",
          name: "Turbo Murlan Custom"
        }
      }
    };

    const onSave = vi.fn(async () => savedRecord);
    const onHostRoom = vi.fn();
    const onPlaytest = vi.fn();

    render(
      <GameBuilderView
        sessionOverride={{
          mode: "create",
          initialDefinition: cloned,
          shareCode: null
        }}
        existingIdsOverride={new Set(["murlan", "color_rush"])}
        onSaveOverride={onSave}
        onCloseOverride={vi.fn()}
        onHostRoomOverride={onHostRoom}
        onPlaytestOverride={onPlaytest}
      />
    );

    // Basics: auto-slugging meta.id from Game Name
    const nameInput = screen.getByLabelText("Game Name");
    fireEvent.change(nameInput, { target: { value: "Turbo Murlan Custom" } });
    expect(screen.getByText("turbo_murlan_custom")).toBeInTheDocument();

    // Live error panel disables Save when description is emptied
    const descInput = screen.getByLabelText("Description");
    fireEvent.change(descInput, { target: { value: "" } });
    const saveBtn = screen.getByRole("button", { name: "Save Preset" });
    expect(saveBtn).toBeDisabled();
    expect(screen.getByText(/1 Error/)).toBeInTheDocument();

    fireEvent.change(descInput, {
      target: { value: "Fast-paced Murlan variant with custom rules." }
    });
    expect(saveBtn).toBeEnabled();

    // Switch to Deck & Cards tab and toggle a card effect
    fireEvent.click(screen.getByRole("tab", { name: "Deck & Cards" }));
    expect(screen.getByText(/Live Preview/)).toBeInTheDocument();
    const clearPileCheckbox = screen.getByLabelText(/Clear Pile/);
    fireEvent.click(clearPileCheckbox);
    expect(clearPileCheckbox).toBeChecked();

    // Switch to House Rules tab and add a new house rule
    fireEvent.click(screen.getByRole("tab", { name: "House Rules" }));
    fireEvent.click(screen.getByRole("button", { name: "Add House Rule" }));
    expect(screen.getByText(/Patches valid/)).toBeInTheDocument();

    // Switch to JSON tab and test invalid + valid JSON apply
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }));
    const jsonTextarea = screen.getByLabelText("GameDefinition JSON editor");
    const validJson = (jsonTextarea as HTMLTextAreaElement).value;
    fireEvent.change(jsonTextarea, { target: { value: "{bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply JSON" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.change(jsonTextarea, { target: { value: validJson } });
    fireEvent.click(screen.getByRole("button", { name: "Apply JSON" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Save and verify Share Code banner + Host Room Now button
    fireEvent.click(screen.getByRole("button", { name: "Save Preset" }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText("TALO9988")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Playtest vs Bots" })[0]!);
    await waitFor(() => {
      expect(onPlaytest).toHaveBeenCalledWith(
        "turbo_murlan_custom",
        "Turbo Murlan Custom"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Host Room Now" }));
    expect(onHostRoom).toHaveBeenCalledWith("turbo_murlan_custom");
  });
});
