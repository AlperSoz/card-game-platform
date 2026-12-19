import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MURLAN_PRESET, type GameDefinition, type MatchResult } from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";

function cloneCustomPreset(id: string, name: string): GameDefinition {
  const copy = structuredClone(MURLAN_PRESET);
  copy.meta.id = id;
  copy.meta.name = name;
  return copy;
}

function makeMatchResult(
  matchId: string,
  playerId: string,
  displayName: string,
  won: boolean,
  presetId = "murlan",
  presetName = "Murlan"
): MatchResult {
  const now = new Date().toISOString();
  return {
    matchId,
    presetId,
    presetName,
    presetVersion: "1.0.0",
    houseRulesApplied: {},
    roundsPlayed: 1,
    startedAt: now,
    finishedAt: now,
    placements: [
      {
        playerId: won ? playerId : "bot_1",
        displayName: won ? displayName : "Bot Nova",
        placement: 1,
        score: 100,
        roundPlacements: [1]
      },
      {
        playerId: won ? "bot_1" : playerId,
        displayName: won ? "Bot Nova" : displayName,
        placement: 2,
        score: 0,
        roundPlacements: [2]
      }
    ]
  };
}

describe("Phase 10 — Persistent Profiles, Preset Ownership & Cosmetics/Entitlements", () => {
  let server: TaloServerInstance | null = null;
  let tempDir: string | null = null;

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it("upgrades a guest session into a registered account preserving playerId, history, and presets while unlocking account cosmetics", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    // 1. Create guest session
    const guestRes = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "AlperGuest" })
    });
    expect(guestRes.status).toBe(201);
    const guest = (await guestRes.json()) as {
      playerId: string;
      displayName: string;
      token: string;
      accountKind: string;
      username: string | null;
    };
    expect(guest.accountKind).toBe("guest");
    expect(guest.username).toBeNull();

    // 2. Seed a match result for the guest & create a custom preset
    server.storage.saveMatchResult(
      "room_1",
      makeMatchResult("m_guest_1", guest.playerId, guest.displayName, true)
    );
    const presetRes = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${guest.token}`
      },
      body: JSON.stringify({
        definition: cloneCustomPreset("guest_remix", "Guest Remix")
      })
    });
    expect(presetRes.status).toBe(201);
    const presetBody = (await presetRes.json()) as {
      preset: { authorPlayerId: string; authorDisplayName: string };
      newlyUnlocked: Array<{ id: string }>;
    };
    expect(presetBody.preset.authorPlayerId).toBe(guest.playerId);
    expect(presetBody.preset.authorDisplayName).toBe("AlperGuest");
    expect(presetBody.newlyUnlocked.map((u) => u.id)).toContain(
      "emerald-guilloche"
    );

    // 3. Guest cannot equip registered-account-only felt before upgrading
    const lockedEquip = await fetch(`${url}/api/profile/me`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${guest.token}`
      },
      body: JSON.stringify({
        equippedCosmetics: { feltId: "midnight-sapphire" }
      })
    });
    expect(lockedEquip.status).toBe(403);
    const lockedErr = (await lockedEquip.json()) as { code: string };
    expect(lockedErr.code).toBe("COSMETIC_LOCKED");

    // 4. Upgrade guest session to registered account
    const upgradeRes = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${guest.token}`
      },
      body: JSON.stringify({
        username: "alper_p10",
        password: "strongPassword123",
        displayName: "Alper"
      })
    });
    expect(upgradeRes.status).toBe(201);
    const upgraded = (await upgradeRes.json()) as {
      session: {
        playerId: string;
        accountKind: string;
        username: string;
        displayName: string;
        token: string;
      };
      profile: {
        playerId: string;
        unlockedCosmeticIds: string[];
        stats: { matchesPlayed: number; wins: number; winRate: number };
      };
      newlyUnlocked: Array<{ id: string }>;
    };
    expect(upgraded.session.playerId).toBe(guest.playerId);
    expect(upgraded.session.accountKind).toBe("registered");
    expect(upgraded.session.username).toBe("alper_p10");
    expect(upgraded.profile.stats).toEqual({
      matchesPlayed: 1,
      wins: 1,
      winRate: 100,
      favoritePresetName: "Murlan"
    });
    expect(upgraded.profile.unlockedCosmeticIds).toEqual(
      expect.arrayContaining([
        "midnight-sapphire",
        "noir-slate",
        "royal-velvet-burgundy",
        "royal-crimson-crest",
        "emerald-guilloche"
      ])
    );

    // Preset author display name synced on upgrade
    const fetchedPreset = await fetch(`${url}/api/presets/guest_remix`);
    const fetchedBody = (await fetchedPreset.json()) as {
      preset: { authorPlayerId: string; authorDisplayName: string };
    };
    expect(fetchedBody.preset.authorPlayerId).toBe(guest.playerId);
    expect(fetchedBody.preset.authorDisplayName).toBe("Alper");

    // 5. Duplicate username (case-insensitive) rejected with 409
    const dupRes = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "ALPER_P10",
        password: "anotherPassword123",
        displayName: "Other"
      })
    });
    expect(dupRes.status).toBe(409);

    // 6. Login verifies password via scrypt + timingSafeEqual
    const badLogin = await fetch(`${url}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "alper_p10", password: "wrongPassword" })
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await fetch(`${url}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "alper_p10",
        password: "strongPassword123"
      })
    });
    expect(goodLogin.status).toBe(200);
    const loginBody = (await goodLogin.json()) as {
      session: { token: string; playerId: string };
    };
    expect(loginBody.session.playerId).toBe(guest.playerId);

    // 7. Registered user can equip unlocked felt and update displayName (re-issues token)
    const patchRes = await fetch(`${url}/api/profile/me`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${loginBody.session.token}`
      },
      body: JSON.stringify({
        displayName: "AlperPro",
        equippedCosmetics: {
          feltId: "midnight-sapphire",
          cardFaceId: "noir-slate"
        }
      })
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      profile: {
        displayName: string;
        equippedCosmetics: { feltId: string; cardFaceId: string };
      };
      session?: { displayName: string; token: string };
    };
    expect(patchBody.profile.displayName).toBe("AlperPro");
    expect(patchBody.profile.equippedCosmetics.feltId).toBe("midnight-sapphire");
    expect(patchBody.session?.displayName).toBe("AlperPro");
  });

  it("enforces preset ownership on PUT/DELETE while keeping legacy unowned presets editable", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const owner = (await (
      await fetch(`${url}/api/sessions/guest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: "Creator" })
      })
    ).json()) as { playerId: string; token: string };

    const visitor = (await (
      await fetch(`${url}/api/sessions/guest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: "Visitor" })
      })
    ).json()) as { playerId: string; token: string };

    // Create owned custom preset
    const ownedDef = cloneCustomPreset("owned_murlan", "Owned Murlan");
    const createOwned = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${owner.token}`
      },
      body: JSON.stringify({ definition: ownedDef })
    });
    expect(createOwned.status).toBe(201);

    // Non-owner PUT / DELETE rejected with 403 NOT_PRESET_OWNER
    const visitorPut = await fetch(`${url}/api/presets/owned_murlan`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${visitor.token}`
      },
      body: JSON.stringify({ definition: ownedDef })
    });
    expect(visitorPut.status).toBe(403);
    expect(((await visitorPut.json()) as { code: string }).code).toBe(
      "NOT_PRESET_OWNER"
    );

    const anonDelete = await fetch(`${url}/api/presets/owned_murlan`, {
      method: "DELETE"
    });
    expect(anonDelete.status).toBe(403);
    expect(((await anonDelete.json()) as { code: string }).code).toBe(
      "NOT_PRESET_OWNER"
    );

    // Owner PUT & DELETE succeed
    const ownerUpdateDef = cloneCustomPreset("owned_murlan", "Owned Murlan v2");
    const ownerPut = await fetch(`${url}/api/presets/owned_murlan`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${owner.token}`
      },
      body: JSON.stringify({ definition: ownerUpdateDef })
    });
    expect(ownerPut.status).toBe(200);

    const ownerDel = await fetch(`${url}/api/presets/owned_murlan`, {
      method: "DELETE",
      headers: {
        authorization: `Bearer ${owner.token}`
      }
    });
    expect(ownerDel.status).toBe(200);

    // Legacy unowned preset (created without Bearer header) remains editable/deletable
    const legacyDef = cloneCustomPreset("legacy_open", "Legacy Open");
    const createLegacy = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ definition: legacyDef })
    });
    expect(createLegacy.status).toBe(201);
    const legacyEdit = await fetch(`${url}/api/presets/legacy_open`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ definition: legacyDef })
    });
    expect(legacyEdit.status).toBe(200);
  });

  it("grants royal-gilded after 3 wins and safely migrates pre-Phase-10 SQLite databases", async () => {
    tempDir = mkdtempSync(join(tmpdir(), "talo-p10-"));
    const dbPath = join(tempDir, "legacy.sqlite");

    // Create a pre-Phase-10 SQLite DB without author columns or users table
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE custom_presets (
        id TEXT PRIMARY KEY,
        share_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        definition_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    const def = cloneCustomPreset("pre_p10_preset", "Pre-P10 Preset");
    legacyDb
      .prepare(`
        INSERT INTO custom_presets (id, share_code, name, version, definition_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        def.meta.id,
        "OLDCODE1",
        def.meta.name,
        def.meta.version,
        JSON.stringify(def),
        "2026-12-18T00:00:00.000Z",
        "2026-12-18T00:00:00.000Z"
      );
    legacyDb.close();

    // Boot server against the legacy DB
    server = await createServer({ dbPath, port: 0 });
    const { url } = await server.listen();

    const oldPresetRes = await fetch(`${url}/api/presets/pre_p10_preset`);
    expect(oldPresetRes.status).toBe(200);
    const oldPreset = (await oldPresetRes.json()) as {
      preset: { authorPlayerId: string | null; shareCode: string };
    };
    expect(oldPreset.preset.shareCode).toBe("OLDCODE1");
    expect(oldPreset.preset.authorPlayerId).toBeNull();

    // Create guest & verify 3-win milestone unlocks royal-gilded
    const guest = (await (
      await fetch(`${url}/api/sessions/guest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: "Winner" })
      })
    ).json()) as { playerId: string; displayName: string; token: string };

    server.storage.saveMatchResult(
      "r1",
      makeMatchResult("m1", guest.playerId, guest.displayName, true)
    );
    server.storage.saveMatchResult(
      "r2",
      makeMatchResult("m2", guest.playerId, guest.displayName, true)
    );

    const beforeThirdWin = (await (
      await fetch(`${url}/api/profile/me`, {
        headers: { authorization: `Bearer ${guest.token}` }
      })
    ).json()) as {
      profile: { unlockedCosmeticIds: string[] };
      catalog: Array<{ id: string; progress?: { current: number; target: number } | null }>;
    };
    expect(beforeThirdWin.profile.unlockedCosmeticIds).not.toContain(
      "royal-gilded"
    );
    expect(
      beforeThirdWin.catalog.find((c) => c.id === "royal-gilded")?.progress
    ).toEqual({ current: 2, target: 3 });

    server.storage.saveMatchResult(
      "r3",
      makeMatchResult("m3", guest.playerId, guest.displayName, true)
    );

    const afterThirdWin = (await (
      await fetch(`${url}/api/profile/me`, {
        headers: { authorization: `Bearer ${guest.token}` }
      })
    ).json()) as {
      profile: { unlockedCosmeticIds: string[] };
      newlyUnlocked: Array<{ id: string }>;
    };
    expect(afterThirdWin.profile.unlockedCosmeticIds).toContain("royal-gilded");
    expect(afterThirdWin.newlyUnlocked.map((i) => i.id)).toContain(
      "royal-gilded"
    );
  });
});
