import { describe, expect, it, vi, afterEach } from "vitest";
import { resolveLesson } from "../youtube";
import { generateText } from "../ai";
import { makeSettings, makeTopic } from "../../test/factories";

const topic = makeTopic({
  title: "Integration Techniques",
  subject: "Calculus",
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveLesson — zero-key curated mode", () => {
  it("returns curated channel cards with view-sorted search links", async () => {
    const cards = await resolveLesson(topic, null);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0].source).toBe("curated");
    expect(cards[0].url).toContain("youtube.com/results");
    expect(cards[0].channelSubs).toBeGreaterThan(0);
  });

  it("matches Calculus topics to math channels", async () => {
    const cards = await resolveLesson(topic, null);
    const names = cards.map((c) => c.channelName);
    expect(
      names.some((n) =>
        ["3Blue1Brown", "Khan Academy", "Abdul Bari"].includes(n)
      )
    ).toBe(true);
  });
});

describe("resolveLesson — API key fallbacks", () => {
  it("falls back to curated when fetch rejects (network failure)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down"))
    );
    const cards = await resolveLesson(topic, "fake-key");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0].source).toBe("curated");
  });

  it("falls back to curated on API error status (quota/invalid key)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 403 } as Response)
    );
    const cards = await resolveLesson(topic, "bad-key");
    expect(cards[0].source).toBe("curated");
  });

  it("returns live API cards when all three endpoints succeed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/search"))
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                items: [
                  {
                    id: { videoId: "abc12345678" },
                    snippet: {
                      title: "Integrals lecture",
                      channelTitle: "Khan Academy",
                      channelId: "UCk",
                    },
                  },
                ],
              }),
          } as Response);
        if (url.includes("/channels"))
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                items: [{ id: "UCk", statistics: { subscriberCount: "8000000" } }],
              }),
          } as Response);
        if (url.includes("/videos"))
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                items: [
                  {
                    id: "abc12345678",
                    statistics: { viewCount: "1000000", likeCount: "50000" },
                    contentDetails: { duration: "PT10M30S" },
                  },
                ],
              }),
          } as Response);
        return Promise.reject(new Error("unexpected url"));
      })
    );
    const cards = await resolveLesson(topic, "good-key");
    expect(cards[0].source).toBe("youtube_api");
    expect(cards[0].videoId).toBe("abc12345678");
    expect(cards[0].channelSubs).toBe(8_000_000);
    expect(cards[0].durationSec).toBe(630);
    expect(cards[0].ratingBadge).toContain("%");
  });
});

describe("generateText — LLM fallbacks", () => {
  it("returns null for local provider (no key needed)", async () => {
    expect(await generateText("hi", makeSettings({ aiProvider: "local" }))).toBeNull();
  });

  it("returns null when provider set but key missing", async () => {
    expect(
      await generateText("hi", makeSettings({ aiProvider: "gemini", llmApiKey: null }))
    ).toBeNull();
  });

  it("returns null on Gemini API failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(
      await generateText(
        "hi",
        makeSettings({ aiProvider: "gemini", llmApiKey: "k" })
      )
    ).toBeNull();
  });

  it("returns null on Groq non-OK response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 429 } as Response)
    );
    expect(
      await generateText("hi", makeSettings({ aiProvider: "groq", llmApiKey: "k" }))
    ).toBeNull();
  });
});
