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
  "gemini",
  "openai",
  "anthropic",
  "groq",
  "xai",
  "deepseek",
];



export type WorkDeskProviderOption = {
  value: "auto" | WorkDeskProvider;
  label: string;
  disabled?: boolean;
};

export interface WorkDeskProviderSelectorProps {
  value: "auto" | WorkDeskProvider;
  options: WorkDeskProviderOption[];
  onChange: (provider: "auto" | WorkDeskProvider) => void;
  disabled?: boolean;
}

/**
 * Strongly typed AI provider selector for the WorkDesk UI.
 */
export function WorkDeskProviderSelector({
  value,
  options,
  onChange,
  disabled = false,
}: WorkDeskProviderSelectorProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium">
      <span>AI সেবাদাতা নির্বাচন করুন</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value as "auto" | WorkDeskProvider);
        }}
        className="rounded-md border bg-background px-2.5 py-1.5 text-sm focus:outline-none"
      >
        {options.map(option => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
