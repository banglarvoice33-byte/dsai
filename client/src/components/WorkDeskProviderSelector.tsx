import React from "react";

export type WorkDeskProvider =
  | "openrouter"
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "xai"
  | "cloudflare"
  | "deepseek";

export const PAID_PROVIDERS: ReadonlyArray<WorkDeskProvider> = [
  "openai",
  "anthropic",
  "xai",
  "deepseek",
];

const PROVIDER_LABELS: Record<WorkDeskProvider, string> = {
  openrouter: "OpenRouter",
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
  groq: "Groq",
  xai: "xAI",
  cloudflare: "Cloudflare Workers AI",
  deepseek: "DeepSeek",
};

export interface WorkDeskProviderSelectorProps {
  value: WorkDeskProvider;
  onChange: (provider: WorkDeskProvider) => void;
  disabled?: boolean;
}

/**
 * Strongly typed AI provider selector for the WorkDesk UI.
 */
export function WorkDeskProviderSelector({
  value,
  onChange,
  disabled = false,
}: WorkDeskProviderSelectorProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium">
      <span>AI Provider নির্বাচন করুন</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value as WorkDeskProvider);
        }}
        className="rounded-md border bg-background px-2.5 py-1.5 text-sm focus:outline-none"
      >
        {(Object.keys(PROVIDER_LABELS) as WorkDeskProvider[]).map((key) => (
          <option key={key} value={key}>
            {PROVIDER_LABELS[key]}
          </option>
        ))}
      </select>
    </label>
  );
}
