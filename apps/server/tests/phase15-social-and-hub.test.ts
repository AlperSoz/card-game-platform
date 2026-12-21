import { MURLAN_PRESET } from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";

describe("Phase 15 — Friends System, Profile Privacy & Community Preset Hub", () => {
  let server: TaloServerInstance | null = null;

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
  });

  async function registerUser(
    app: TaloServerInstance["app"],
    username: string,
    displayName: string
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username,
        password: "StrongPassword123!",
        displayName
      }
    });
    expect(res.statusCode).toBe(201);
    return res.json() as {
      session: { playerId: string; token: string; username: string };
      profile: { isPublicProfile: boolean };
    };
  }

  it("gates friends and upvotes behind registered accounts and enforces profile privacy", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0, enableRateLimit: false });
    const { app, storage, roomManager } = server;

    // Guest session blocked from Friends & Likes
    const guestRes = await app.inject({
      method: "POST",
      url: "/api/sessions/guest",
      payload: { displayName: "GuestOne" }
    });
    expect(guestRes.statusCode).toBe(201);
    const guestToken = (guestRes.json() as { token: string }).token;

    const guestFriends = await app.inject({
      method: "GET",
      url: "/api/friends",
      headers: { authorization: `Bearer ${guestToken}` }
    });
    expect(guestFriends.statusCode).toBe(403);
    expect(guestFriends.json().code).toBe("REGISTERED_ACCOUNT_REQUIRED");

    const alice = await registerUser(app, "alice_p15", "Alice");
    const bob = await registerUser(app, "bob_p15", "Bob");
    expect(alice.profile.isPublicProfile).toBe(false);

    // Alice creates a custom Studio game
    const customDef = structuredClone(MURLAN_PRESET);
    customDef.meta.id = "alice_turbo_murlan";
    customDef.meta.name = "Alice Turbo Murlan";
    const createPreset = await app.inject({
      method: "POST",
      url: "/api/presets",
      headers: { authorization: `Bearer ${alice.session.token}` },
      payload: { definition: customDef }
    });
    expect(createPreset.statusCode).toBe(201);

    // Guest cannot upvote custom preset
    const guestLike = await app.inject({
      method: "POST",
      url: `/api/presets/${customDef.meta.id}/like`,
      headers: { authorization: `Bearer ${guestToken}` }
    });
    expect(guestLike.statusCode).toBe(403);

    // Stranger (Bob) sees Private Profile before friending
    const privateProfile = await app.inject({
      method: "GET",
      url: "/api/users/alice_p15/profile",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(privateProfile.statusCode).toBe(200);
    expect(privateProfile.json().canViewDetails).toBe(false);
    expect(privateProfile.json().stats).toBeNull();
    expect(privateProfile.json().customPresets).toEqual([]);

    // Bob sends friend request -> Alice sees incoming -> Alice accepts
    const reqRes = await app.inject({
      method: "POST",
      url: "/api/friends/request",
      headers: { authorization: `Bearer ${bob.session.token}` },
      payload: { username: "alice_p15" }
    });
    expect(reqRes.statusCode).toBe(201);
    const requestId = reqRes.json().friendship.id as string;

    const aliceList = await app.inject({
      method: "GET",
      url: "/api/friends",
      headers: { authorization: `Bearer ${alice.session.token}` }
    });
    expect(aliceList.json().incomingRequests).toHaveLength(1);

    const acceptRes = await app.inject({
      method: "POST",
      url: `/api/friends/requests/${requestId}/accept`,
      headers: { authorization: `Bearer ${alice.session.token}` }
    });
    expect(acceptRes.statusCode).toBe(200);

    // Friend (Bob) can now view Alice's stats & custom games!
    const friendProfile = await app.inject({
      method: "GET",
      url: "/api/users/alice_p15/profile",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(friendProfile.json().canViewDetails).toBe(true);
    expect(friendProfile.json().relationship).toBe("friend");
    expect(friendProfile.json().customPresets).toHaveLength(1);

    // Bob upvotes Alice's game -> likeCount=1, likedByMe=true
    const likeOn = await app.inject({
      method: "POST",
      url: `/api/presets/${customDef.meta.id}/like`,
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(likeOn.statusCode).toBe(200);
    expect(likeOn.json()).toEqual({
      presetId: "alice_turbo_murlan",
      liked: true,
      likeCount: 1
    });

    // Alice hosts a PRIVATE room -> presence must NOT leak private room info!
    const privRoom = roomManager.createRoom(
      { playerId: alice.session.playerId, displayName: "Alice" },
      "sock-a",
      {
        name: "Secret Room",
        presetId: "alice_turbo_murlan",
        visibility: "private",
        botCount: 1
      }
    );
    expect(privRoom.ok).toBe(true);

    const bobFriendsPriv = await app.inject({
      method: "GET",
      url: "/api/friends",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(bobFriendsPriv.json().friends[0].activeRoomId).toBeNull();

    // Starting match increments custom preset play_count!
    const startRes = roomManager.startMatch(alice.session.playerId);
    expect(startRes.ok).toBe(true);
    const listPresets = await app.inject({
      method: "GET",
      url: "/api/presets",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    const hydrated = (
      listPresets.json().presets as Array<{
        id: string;
        playCount: number;
        likeCount: number;
        likedByMe: boolean;
      }>
    ).find((p) => p.id === "alice_turbo_murlan");
    expect(hydrated?.playCount).toBe(1);
    expect(hydrated?.likeCount).toBe(1);
    expect(hydrated?.likedByMe).toBe(true);

    // Public room exposes hostPlayerId & seatedPlayerIds in listPublicLobbies
    const carl = await registerUser(app, "carl_p15", "Carl");
    const pubRoom = roomManager.createRoom(
      { playerId: carl.session.playerId, displayName: "Carl" },
      "sock-c",
      {
        name: "Public Table",
        presetId: "murlan",
        visibility: "public"
      }
    );
    expect(pubRoom.ok).toBe(true);
    const pubLobbies = roomManager.listPublicLobbies();
    expect(pubLobbies[0]?.hostPlayerId).toBe(carl.session.playerId);
    expect(pubLobbies[0]?.seatedPlayerIds).toContain(carl.session.playerId);

    // Removing friendship locks Alice's profile again unless she toggles Public Profile ON
    const delRes = await app.inject({
      method: "DELETE",
      url: `/api/friends/${alice.session.playerId}`,
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(delRes.statusCode).toBe(200);

    const lockedAgain = await app.inject({
      method: "GET",
      url: "/api/users/alice_p15/profile",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(lockedAgain.json().canViewDetails).toBe(false);

    const togglePub = await app.inject({
      method: "PATCH",
      url: "/api/profile/me",
      headers: { authorization: `Bearer ${alice.session.token}` },
      payload: { isPublicProfile: true }
    });
    expect(togglePub.statusCode).toBe(200);
    expect(togglePub.json().profile.isPublicProfile).toBe(true);

    const nowPublic = await app.inject({
      method: "GET",
      url: "/api/users/alice_p15/profile",
      headers: { authorization: `Bearer ${bob.session.token}` }
    });
    expect(nowPublic.json().canViewDetails).toBe(true);

    // Confirm user_version is 14
    expect(storage.getUserById(alice.session.playerId)?.isPublicProfile).toBe(true);
  });
});
