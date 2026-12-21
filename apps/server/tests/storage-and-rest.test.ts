import { MURLAN_PRESET, type GameDefinition } from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { verifySessionToken } from "../src/auth/tokens.js";
import { createServer, type TaloServerInstance } from "../src/server.js";

function cloneCustomPreset(id: string, name: string): GameDefinition {
  const copy = structuredClone(MURLAN_PRESET);
  copy.meta.id = id;
  copy.meta.name = name;
  return copy;
}

describe("SQLite storage & REST endpoints", () => {
  let server: TaloServerInstance | null = null;

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("serves health check and issues verifiable guest session tokens", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const healthRes = await fetch(`${url}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      activeRooms: number;
    };
    expect(health.status).toBe("ok");
    expect(health.activeRooms).toBe(0);

    const guestRes = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "  Alper  " })
    });
    expect(guestRes.status).toBe(201);
    const session = (await guestRes.json()) as {
      playerId: string;
      displayName: string;
      token: string;
    };
    expect(session.displayName).toBe("Alper");
    expect(session.playerId.startsWith("usr_")).toBe(true);

    const verified = verifySessionToken(
      session.token,
      server.config.tokenSecret
    );
    expect(verified?.playerId).toBe(session.playerId);

    const tampered = `${session.token.slice(0, -4)}AAAA`;
    expect(verifySessionToken(tampered, server.config.tokenSecret)).toBeNull();

    const badGuest = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "   " })
    });
    expect(badGuest.status).toBe(400);
  });

  it("lists built-in presets and supports full custom preset CRUD + shareCode lookup", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const listRes = await fetch(`${url}/api/presets`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      presets: Array<{ id: string; source: string }>;
    };
    expect(listBody.presets.map((p) => p.id)).toEqual(
      expect.arrayContaining(["murlan", "color_rush"])
    );

    const guestRes = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "PresetAuthor" })
    });
    const guest = (await guestRes.json()) as { token: string };
    const authHeaders = {
      "content-type": "application/json",
      authorization: `Bearer ${guest.token}`
    };

    // Unauthenticated mutations are rejected with 401
    const unauthCreate = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ definition: cloneCustomPreset("anon_x", "Anon X") })
    });
    expect(unauthCreate.status).toBe(401);

    // Built-in presets cannot be modified or deleted
    const forbidUpdate = await fetch(`${url}/api/presets/murlan`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ definition: MURLAN_PRESET })
    });
    expect(forbidUpdate.status).toBe(403);

    const forbidDelete = await fetch(`${url}/api/presets/murlan`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${guest.token}` }
    });
    expect(forbidDelete.status).toBe(403);

    // Invalid GameDefinition rejected
    const invalidCreate = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ definition: { meta: { id: "broken" } } })
    });
    expect(invalidCreate.status).toBe(400);

    // Create custom preset
    const customDef = cloneCustomPreset("turbo_murlan", "Turbo Murlan");
    const createRes = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ definition: customDef })
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      preset: {
        id: string;
        shareCode: string;
        source: string;
        name: string;
      };
    };
    expect(createdBody.preset.id).toBe("turbo_murlan");
    expect(createdBody.preset.source).toBe("custom");
    expect(createdBody.preset.shareCode).toMatch(/^[A-Z0-9]{8}$/);

    // Fetch by ID and by shareCode (case-insensitive)
    const byIdRes = await fetch(`${url}/api/presets/turbo_murlan`);
    expect(byIdRes.status).toBe(200);
    const byCodeRes = await fetch(
      `${url}/api/presets/${createdBody.preset.shareCode.toLowerCase()}`
    );
    expect(byCodeRes.status).toBe(200);
    const byCodeBody = (await byCodeRes.json()) as {
      preset: { id: string; shareCode: string };
    };
    expect(byCodeBody.preset.id).toBe("turbo_murlan");

    // Update custom preset
    const updatedDef = cloneCustomPreset("turbo_murlan", "Turbo Murlan v2");
    updatedDef.meta.version = "2.0.0";
    const updateRes = await fetch(`${url}/api/presets/turbo_murlan`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ definition: updatedDef })
    });
    expect(updateRes.status).toBe(200);
    const updateBody = (await updateRes.json()) as {
      preset: { name: string; version: string };
    };
    expect(updateBody.preset.name).toBe("Turbo Murlan v2");
    expect(updateBody.preset.version).toBe("2.0.0");

    // Delete custom preset
    const delRes = await fetch(`${url}/api/presets/turbo_murlan`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${guest.token}` }
    });
    expect(delRes.status).toBe(200);

    const afterDelete = await fetch(`${url}/api/presets/turbo_murlan`);
    expect(afterDelete.status).toBe(404);
  });
});
