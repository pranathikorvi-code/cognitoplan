/**
 * Optional LLM upgrade path: Gemini or Groq via raw fetch (no SDKs).
 * Returns null when no provider/key is configured or the call fails —
 * callers MUST fall back to the local engines in that case.
 * API keys are sent only to the provider's own endpoint, never logged.
 */
import type { AiSettings } from "./schema";

export async function generateText(
  prompt: string,
  settings: AiSettings
): Promise<string | null> {
  const key = settings.llmApiKey?.trim();
  if (!key || settings.aiProvider === "local") return null;

  try {
    if (settings.aiProvider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 1024, temperature: 0.3 },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const text: string | undefined =
        data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text?.trim() || null;
    }

    if (settings.aiProvider === "groq") {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 1024,
          temperature: 0.3,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text: string | undefined = data?.choices?.[0]?.message?.content;
      return text?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}
