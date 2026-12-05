import React from "react";
import { PAID_PROVIDERS, type WorkDeskProvider } from "./WorkDeskProviderSelector";

export interface ProviderConsentGateProps {
  provider: WorkDeskProvider;
  consent: boolean;
  onConsentChange: (checked: boolean) => void;
  ageConfirmed: boolean;
  onAgeChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Checks whether a provider is in PAID_PROVIDERS regardless of whether
 * PAID_PROVIDERS is exported as a Set or a readonly array.
 */
function isPaidProvider(provider: WorkDeskProvider): boolean {
  if (PAID_PROVIDERS instanceof Set) {
    return PAID_PROVIDERS.has(provider);
  }
  if (Array.isArray(PAID_PROVIDERS)) {
    return PAID_PROVIDERS.includes(provider);
  }
  return false;
}

/**
 * Renders user consent and age/terms confirmation checkboxes before
 * dispatching prompts to external or paid AI providers.
 */
export function ProviderConsentGate({
  provider,
  consent,
  onConsentChange,
  ageConfirmed,
  onAgeChange,
  disabled = false,
}: ProviderConsentGateProps) {
  const isPaid = isPaidProvider(provider);
  const requiresAgeConfirmation = provider === "groq";
  const providerLabel: Record<WorkDeskProvider, string> = {
    openrouter: "OpenRouter", gemini: "Google Gemini", openai: "OpenAI API",
    anthropic: "Anthropic Claude", groq: "Groq", xai: "xAI",
    cloudflare: "Cloudflare Workers AI", deepseek: "DeepSeek",
  };

  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <label className="flex items-start gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={consent}
          disabled={disabled}
          onChange={(e) => onConsentChange(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          নির্বাচিত প্রোভাইডার (<strong>{providerLabel[provider]}</strong>)-এ প্রম্পট ও ডেটা পাঠানোর সম্মতি দিচ্ছি
          {isPaid ? " (পেইড/ক্রেডিট ব্যবহার হতে পারে)" : ""}.
        </span>
      </label>

      {requiresAgeConfirmation && (
        <label className="flex items-start gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={ageConfirmed}
            disabled={disabled}
            onChange={(e) => onAgeChange(e.target.checked)}
            className="mt-0.5"
          />
          <span>আমি প্রযোজ্য বয়স ও ব্যবহারের শর্তাবলি নিশ্চিত করছি।</span>
        </label>
      )}
    </div>
  );
}
