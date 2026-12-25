import { Platform } from "react-native";

import {
  blockPanda,
  deleteAccount,
  deleteMatch,
  exchange,
  getWallet,
  getSubscription,
  likeProfile,
  listBlocks,
  listDiscoverProfiles,
  listMatches,
  listMessages,
  listNotifications,
  listMoodPosts,
  listMoodComments,
  addMoodComment,
  getMyEarnings,
  registerPushToken,
  markMatchRead,
  passProfile,
  reportPanda,
  requestBotReply,
  sendMessage,
  buyItem,
  claimDailyBamboo,
  startBoost,
  setApiUser,
  setMyStatus,
  updateEmail,
  updateMyProfile,
  updatePreferences,
  playFlute,
  uploadPhoto,
  undoSwipe,
  unblockPanda,
  verifyBackendSession,
} from "./index";
import { getPaymentStatus, startCheckout } from "./payments";
import { getPandaById } from "../data";

jest.mock("expo-linking", () => ({
  createURL: () => "bamboo://paywall",
}));

describe("verifyBackendSession", () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalApiUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    }
  });

  it("sends the Auth0 token to the live current-user endpoint", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080/";
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: "auth0|test-user",
        email: "panda@example.com",
        profile: null,
      }),
    } as Response);

    await expect(
      verifyBackendSession("test-access-token", "auth0|test-user"),
    ).resolves.toMatchObject({
      id: "auth0|test-user",
      profile: null,
    });

    const [url, init] = jest.mocked(fetch).mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("preserves backend auth errors as ApiErrors", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: "You are not logged in." }),
    } as Response);

    await expect(
      verifyBackendSession("expired-token", "auth0|test-user"),
    ).rejects.toMatchObject({
      message: "You are not logged in.",
      status: 401,
    });
  });

  it("rejects a response for a different Auth0 user", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: "auth0|another-user",
        email: "panda@example.com",
        profile: null,
      }),
    } as Response);

    await expect(
      verifyBackendSession("test-access-token", "auth0|test-user"),
    ).rejects.toMatchObject({ status: 502 });
  });

  it("saves a profile with the Auth0 token and returns the persisted user", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const savedUser = {
      id: "auth0|test-user",
      email: "panda@example.com",
      profile: {
        name: "Bao",
        age: 24,
        bio: "Here for the bamboo.",
        photos: [
          {
            id: "0123456789abcdef0123456789abcdef",
            url: "https://photos.example/signed",
            thumbUrl: "https://photos.example/signed",
            alt: "Your photo",
            source: "user",
          },
        ],
        interests: ["tea", "hiking", "books"],
        location: "Chengdu",
        species: "giant",
      },
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => savedUser,
    } as Response);

    await expect(
      updateMyProfile(
        {
          name: "Bao",
          age: 24,
          bio: "Here for the bamboo.",
          photos: [
            {
              id: "0123456789abcdef0123456789abcdef",
              url: "file:///photo.jpg",
              thumbUrl: "file:///photo.jpg",
              alt: "Your photo",
              source: "user",
            },
          ],
          interests: ["tea", "hiking", "books"],
          location: "Chengdu",
        },
        "test-access-token",
      ),
    ).resolves.toEqual(savedUser);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me/profile");
    expect(init?.method).toBe("PUT");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
    expect(init?.body).toBe(
      JSON.stringify({
        name: "Bao",
        age: 24,
        bio: "Here for the bamboo.",
        photos: [
          {
            id: "0123456789abcdef0123456789abcdef",
            url: "file:///photo.jpg",
            thumbUrl: "file:///photo.jpg",
            alt: "Your photo",
            source: "user",
          },
        ],
        interests: ["tea", "hiking", "books"],
        location: "Chengdu",
      }),
    );
  });

  it("uploads a picked photo as multipart data with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const uploadedPhoto = {
      id: "0123456789abcdef0123456789abcdef",
      url: "https://photos.example/signed",
      thumbUrl: "https://photos.example/signed",
      alt: "Your photo",
      source: "user",
    };
    const fetchMock = jest.spyOn(globalThis, "fetch");
    if (Platform.OS === "web") {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        blob: async () => new Blob(["image"]),
      } as Response);
    }
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => uploadedPhoto,
    } as Response);

    await expect(
      uploadPhoto("file:///picked-photo.jpg", "test-access-token"),
    ).resolves.toEqual(uploadedPhoto);

    const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
    expect(url).toBe("http://localhost:8080/api/v1/me/photos");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("saves discovery preferences with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const preferences = {
      minAge: 18,
      maxAge: 35,
      maxDistanceKm: null,
      interests: ["tea", "hiking", "books"],
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => preferences,
    } as Response);

    await expect(
      updatePreferences(preferences, "test-access-token"),
    ).resolves.toEqual(preferences);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me/preferences");
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe(JSON.stringify(preferences));
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("saves the live note with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const status = { text: "napping", updatedAt: "2026-12-21T10:00:00Z" };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status }),
    } as Response);

    await expect(
      setMyStatus(" napping ", "test-access-token"),
    ).resolves.toEqual(status);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me/status");
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe(JSON.stringify({ text: "napping" }));
  });

  it("changes the email with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const savedUser = {
      id: "auth0|test-user",
      email: "new@example.com",
      profile: null,
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => savedUser,
    } as Response);

    await expect(
      updateEmail("new@example.com", "test-access-token"),
    ).resolves.toEqual(savedUser);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me/email");
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe(JSON.stringify({ email: "new@example.com" }));
  });

  it("deletes the live account with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 204,
    } as Response);

    await expect(deleteAccount("test-access-token")).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/me");
    expect(init?.method).toBe("DELETE");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("loads live discover profiles", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const panda = {
      id: "panda|test",
      kind: "user",
      name: "Bao",
      species: "giant",
      age: 24,
      bio: "Here for the bamboo.",
      photos: [],
      interests: ["tea", "hiking", "books"],
      location: "Chengdu",
      distanceKm: 12,
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [panda],
    } as Response);

    await expect(listDiscoverProfiles("test-access-token")).resolves.toEqual([
      panda,
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/discover");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("sends a live like and returns the match", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const match = {
      id: "match-id",
      pandaId: "panda|test",
      matchedAt: "2026-12-18T10:00:00Z",
      unreadCount: 0,
      superLike: true,
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ match }),
    } as Response);

    await expect(
      likeProfile("panda|test", { superLike: true }, "test-access-token"),
    ).resolves.toEqual(match);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/discover/panda%7Ctest/like");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ superLike: true }));
  });

  it("sends live pass and undo requests", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 204,
    } as Response);

    await passProfile("panda|test", "test-access-token");
    await undoSwipe("panda|test", "test-access-token");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/discover/panda%7Ctest/pass",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/discover/panda%7Ctest/undo",
    );
  });

  it("loads live blocked profiles", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const blocks = [
      {
        pandaId: "panda|test",
        blockedAt: "2026-12-18T10:00:00Z",
      },
    ];
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => blocks,
    } as Response);

    await expect(listBlocks("test-access-token")).resolves.toEqual(blocks);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/blocks");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-access-token",
    );
  });

  it("blocks, reports and unblocks with the Auth0 token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 204,
    } as Response);

    await blockPanda("panda|test", "test-access-token");
    await reportPanda("panda|test", "Harassment", "Rude", "test-access-token");
    await unblockPanda("panda|test", "test-access-token");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/blocks",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/reports",
    );
    expect(fetchMock.mock.calls[2][0]).toBe(
      "http://localhost:8080/api/v1/blocks/panda%7Ctest",
    );
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({
        pandaId: "panda|test",
        reason: "Harassment",
        details: "Rude",
      }),
    );
  });

  it("loads live matches and messages", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const match = {
      id: "match-id",
      pandaId: "panda|test",
      matchedAt: "2026-12-18T10:00:00Z",
      unreadCount: 1,
    };
    const message = {
      id: "message-id",
      matchId: "match-id",
      sender: "panda|test",
      text: "Hello",
      sentAt: "2026-12-18T10:01:00Z",
      read: false,
    };
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [match],
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [message],
      } as Response);

    await expect(listMatches("test-access-token")).resolves.toEqual([match]);
    await expect(
      listMessages("match-id", "test-access-token"),
    ).resolves.toEqual([
      {
        ...message,
        sender: "panda|test",
        status: "sent",
      },
    ]);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/matches",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/matches/match-id/messages",
    );
  });

  it("sends a live retry-safe message", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    setApiUser("auth0|test-user");
    const message = {
      id: "message-id",
      matchId: "match-id",
      sender: "auth0|test-user",
      text: "Hello",
      sentAt: "2026-12-18T10:01:00Z",
      read: false,
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => message,
    } as Response);

    await expect(
      sendMessage("match-id", "Hello", "client-id", {}, "test-access-token"),
    ).resolves.toMatchObject({
      id: "message-id",
      sender: "me",
      status: "sent",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/matches/match-id/messages");
    expect(init?.body).toBe(
      JSON.stringify({ text: "Hello", clientId: "client-id" }),
    );
    setApiUser(null);
  });

  it("asks the live backend for a stored bot reply", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    setApiUser("auth0|test-user");
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        id: "reply-id",
        matchId: "match-id",
        sender: "p1",
        text: "tea time :happy:",
        sentAt: "2026-12-18T10:02:00Z",
        read: false,
      }),
    } as Response);

    await expect(
      requestBotReply("match-id", "test-access-token"),
    ).resolves.toMatchObject({ id: "reply-id", sender: "p1", status: "sent" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/matches/match-id/reply");
    expect(init?.method).toBe("POST");
    setApiUser(null);
  });

  it("deletes and marks a live match read", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 204,
    } as Response);

    await deleteMatch("match-id", "test-access-token");
    await markMatchRead("match-id", "test-access-token");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/matches/match-id",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/matches/match-id/read",
    );
  });

  it("loads and starts a live subscription boost", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const subscription = {
      tier: "premium",
      renewsAt: null,
      usage: {
        likes: 0,
        superLikes: 0,
        undos: 0,
        resetsAt: "2026-12-19T00:00:00Z",
      },
      boost: {
        availableAt: "2026-12-25T10:00:00Z",
        activeUntil: "2026-12-18T10:30:00Z",
      },
    };
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => subscription,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => subscription,
      } as Response);

    await expect(getSubscription("test-access-token")).resolves.toEqual(
      subscription,
    );
    await expect(startBoost("test-access-token")).resolves.toEqual(
      subscription,
    );

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/me/subscription",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/me/boost",
    );
  });

  it("creates and checks a live payment", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          paymentId: "tr_test",
          checkoutUrl: "https://checkout.example",
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: "paid",
          tier: "plus",
          pack: null,
        }),
      } as Response);

    await expect(
      startCheckout({ tier: "plus" }, "test-access-token"),
    ).resolves.toMatchObject({
      paymentId: "tr_test",
      checkoutUrl: "https://checkout.example",
    });
    await expect(
      getPaymentStatus("tr_test", "test-access-token"),
    ).resolves.toMatchObject({ status: "paid", tier: "plus" });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/payments",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/payments/tr_test",
    );
  });

  it("loads and changes a live wallet", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const wallet = {
      coins: 100,
      bamboo: 20,
      lanterns: 1,
      flutes: 1,
      likesUnlockedUntil: null,
      extraSuperLikes: 0,
      extraUndos: 0,
      nextDailyClaimAt: null,
    };
    const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => wallet,
    } as Response);

    await expect(getWallet("test-access-token")).resolves.toEqual(wallet);
    await expect(claimDailyBamboo("test-access-token")).resolves.toEqual(
      wallet,
    );
    await expect(buyItem("superLike1", "test-access-token")).resolves.toEqual(
      wallet,
    );
    await expect(exchange("bamboo50", "test-access-token")).resolves.toEqual(
      wallet,
    );
    await expect(playFlute("test-access-token")).resolves.toEqual(wallet);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/me/wallet",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:8080/api/v1/me/wallet/daily",
    );
    expect(fetchMock.mock.calls[2][0]).toBe(
      "http://localhost:8080/api/v1/me/wallet/purchases",
    );
    expect(fetchMock.mock.calls[3][0]).toBe(
      "http://localhost:8080/api/v1/me/wallet/exchange",
    );
    expect(fetchMock.mock.calls[4][0]).toBe(
      "http://localhost:8080/api/v1/me/wallet/flute",
    );
  });

  it("loads live notifications and saves a push token", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const events = [
      {
        id: "12",
        kind: "match",
        createdAt: "2026-12-21T10:00:00Z",
        pandaId: "auth0|other",
        matchId: "m1",
      },
    ];
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => events,
      } as Response)
      .mockResolvedValueOnce({ ok: false, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: true, status: 204 } as Response);

    await expect(listNotifications("11", "test-access-token")).resolves.toEqual(
      events,
    );
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/me/notifications?after=11",
    );
    await expect(
      listNotifications(undefined, "test-access-token"),
    ).rejects.toThrow();
    await registerPushToken(
      "ExponentPushToken[abc]",
      "android",
      "test-access-token",
    );
    expect(fetchMock.mock.calls[2][0]).toBe(
      "http://localhost:8080/api/v1/me/push-tokens",
    );
    expect(fetchMock.mock.calls[2][1]?.body).toBe(
      JSON.stringify({ token: "ExponentPushToken[abc]", platform: "android" }),
    );
  });

  it("retries a dropped wallet spend once with the same clientId", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const wallet = {
      coins: 0,
      bamboo: 5,
      lanterns: 0,
      flutes: 0,
      likesUnlockedUntil: null,
      extraSuperLikes: 1,
      extraUndos: 0,
      nextDailyClaimAt: null,
    };
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Network request failed"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => wallet,
      } as Response);

    await expect(buyItem("superLike1", "test-access-token")).resolves.toEqual(
      wallet,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const second = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(first.itemId).toBe("superLike1");
    expect(first.clientId).toEqual(expect.any(String));
    expect(second.clientId).toBe(first.clientId);
  });

  it("keeps the clientId of a spend without a clear answer for the next try", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const answer = (status: number, body: unknown) =>
      ({ ok: status < 400, status, json: async () => body }) as Response;
    const wallet = {
      coins: 0,
      bamboo: 5,
      lanterns: 0,
      flutes: 0,
      likesUnlockedUntil: null,
      extraSuperLikes: 0,
      extraUndos: 1,
      nextDailyClaimAt: null,
    };
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(answer(500, { error: "Wallet not reloaded." }))
      .mockResolvedValueOnce(answer(200, wallet))
      .mockResolvedValueOnce(answer(400, { error: "Not enough bamboo." }))
      .mockResolvedValueOnce(answer(200, wallet));

    await expect(buyItem("undo1", "test-access-token")).rejects.toThrow();
    await buyItem("undo1", "test-access-token");
    await expect(buyItem("undo1", "test-access-token")).rejects.toThrow();
    await buyItem("undo1", "test-access-token");

    const ids = fetchMock.mock.calls.map(
      ([, init]) => JSON.parse(String(init?.body)).clientId,
    );
    // The unclear one is repeated; a success and a refusal are final.
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[1]);
    expect(ids[3]).not.toBe(ids[2]);
  });

  it("remembers the profile a live match carries", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const panda = {
      id: "auth0|real-person",
      kind: "user",
      name: "Lin",
      species: "giant",
      age: 27,
      bio: "Hi",
      photos: [],
      interests: ["tea", "hiking", "music"],
      location: "Chengdu",
    };
    jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          id: "m-real",
          pandaId: panda.id,
          matchedAt: "2026-12-21T10:00:00Z",
          unreadCount: 0,
          panda,
        },
      ],
    } as Response);

    const [match] = await listMatches("test-access-token");
    expect(match).not.toHaveProperty("panda");
    expect(getPandaById(panda.id)?.name).toBe("Lin");
  });

  it("loads the live Bamboon feed, comments and earnings", async () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8080";
    const creator = {
      id: "auth0|creator",
      kind: "user",
      name: "Bao",
      species: "giant",
      age: 30,
      bio: "Posts bamboo",
      photos: [],
      interests: ["tea", "hiking", "music"],
      location: "Chengdu",
    };
    const post = {
      id: "11111111-1111-1111-1111-111111111111",
      pandaId: creator.id,
      caption: "Members only",
      media: {
        kind: "photo",
        photo: { id: "p1", url: "", thumbUrl: "", alt: "x", source: "user" },
      },
      postedAt: "2026-12-21T10:00:00Z",
      likeCount: 2,
      likedByMe: false,
      commentCount: 0,
      coinPrice: 15,
      locked: true,
      panda: creator,
    };
    const comment = {
      id: "c1",
      postId: post.id,
      authorId: "me",
      text: "Nice",
      gift: { kind: "bamboo", count: 3 },
      createdAt: "2026-12-21T10:01:00Z",
      likeCount: 0,
      likedByMe: false,
    };
    const earnings = { sharePercent: 80, totalCoins: 12, posts: [] };
    const ok = (body: unknown) =>
      ({ ok: true, status: 200, json: async () => body }) as Response;
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(ok([post]))
      .mockResolvedValueOnce(ok([comment]))
      .mockResolvedValueOnce(ok(comment))
      .mockResolvedValueOnce(ok(earnings));

    const [feedPost] = await listMoodPosts("test-access-token");
    expect(feedPost).not.toHaveProperty("panda");
    expect(feedPost.locked).toBe(true);
    expect(getPandaById(creator.id)?.name).toBe("Bao");
    await expect(
      listMoodComments(post.id, "test-access-token"),
    ).resolves.toEqual([comment]);
    await addMoodComment(
      post.id,
      { text: "Nice", gift: { kind: "bamboo", count: 3 }, clientId: "k1" },
      "test-access-token",
    );
    expect(fetchMock.mock.calls[2][0]).toBe(
      `http://localhost:8080/api/v1/mood/posts/${post.id}/comments`,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      text: "Nice",
      gift: { kind: "bamboo", count: 3 },
      clientId: "k1",
    });
    await expect(getMyEarnings("test-access-token")).resolves.toEqual(earnings);
  });
});
