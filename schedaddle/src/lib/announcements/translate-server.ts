import Anthropic from "@anthropic-ai/sdk";
import type { LanguageCode } from "./announcements";
import {
  translationFromResponse,
  translationSystemPrompt,
  translationUserMessage,
  type TranslateResult,
} from "./translation";

/**
 * PB-17 Auto-translate: asks Claude to translate an announcement. Server
 * only: it reads ANTHROPIC_API_KEY, which must never reach the browser.
 * Without the key the feature is off and the button isn't shown.
 */

const MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;

/** Whether Auto-translate is set up on this server. */
export function canAutoTranslate(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient(): Anthropic {
  // Created on first use, like the Supabase client, so builds don't need the key.
  // One retry and a 30 s timeout: someone is waiting in the dialog.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export async function translateAnnouncement(english: string, language: LanguageCode): Promise<TranslateResult> {
  if (!canAutoTranslate()) return { ok: false, message: "Auto-translate isn't set up yet." };

  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      // Generous for a 2,000-character message plus the model's own thinking.
      max_tokens: 8000,
      // A translation needs little reasoning, so keep it quick and cheap.
      output_config: { effort: "low" },
      // If a request is ever declined, Anthropic re-runs it on its recommended
      // fallback model instead of returning a refusal.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: translationSystemPrompt(language),
      messages: [{ role: "user", content: translationUserMessage(english) }],
    });
    return translationFromResponse(response);
  } catch (error) {
    // Most specific first. Never log the message text or the key.
    if (error instanceof Anthropic.RateLimitError) {
      return { ok: false, message: "Auto-translate is busy right now. Try again in a minute." };
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error("Auto-translate: the Anthropic API key was rejected.");
      return { ok: false, message: "Auto-translate isn't available right now." };
    }
    if (error instanceof Anthropic.APIConnectionError) {
      console.error("Auto-translate: couldn't reach the Anthropic API.");
      return { ok: false, message: "Couldn't reach the translation service. Try again." };
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`Auto-translate: Anthropic API error ${error.status}.`);
      return { ok: false, message: "The translation didn't work. Try again." };
    }
    throw error;
  }
}
