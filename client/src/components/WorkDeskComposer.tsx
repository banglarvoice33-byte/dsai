import { useCallback, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, ChevronDown, Mic, Plus, Square, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isImeComposing } from "@/lib/ime";
import { appendDictation } from "@/lib/speechInput";
import { useSpeechInput } from "@/lib/useSpeechInput";

export type ComposerAction = {
  id: string;
  label: string;
  description?: string;
  icon: LucideIcon;
  onSelect: () => void;
};

export type ComposerModel = {
  id: string;
  label: string;
  hint?: string;
};

export type WorkDeskComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  busy?: boolean;
  disabled?: boolean;
  placeholder?: string;
  actions: ComposerAction[];
  models: ComposerModel[];
  modelId: string;
  onModelChange: (id: string) => void;
  inputId?: string;
  label?: string;
  speechLang?: string;
  canSubmit?: boolean;
  maxLength?: number;
  onFocusChange?: (focused: boolean) => void;
  /**
   * Defers Enter-to-submit on touch/coarse-pointer devices so mobile users can
   * insert newlines naturally without accidental submission. Defaults to true.
   */
  deferEnterSubmitOnCoarsePointer?: boolean;
};

const MAX_HEIGHT_PX = 200;

/**
 * Safely detects coarse-pointer (touch) devices without throwing in SSR,
 * older WebViews, or non-browser test runners.
 */
function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }

  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

export default function WorkDeskComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  busy = false,
  disabled = false,
  placeholder = "আপনার কাজ লিখুন…",
  actions,
  models,
  modelId,
  onModelChange,
  inputId = "workdesk-composer-input",
  label = "আপনার কাজ লিখুন",
  maxLength,
  onFocusChange,
  speechLang,
  canSubmit,
  deferEnterSubmitOnCoarsePointer = true,
}: WorkDeskComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync latest callbacks/values into refs to avoid stale closures in async/speech callbacks.
  const valueRef = useRef(value);
  valueRef.current = value;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const speech = useSpeechInput({
    lang: speechLang,
    onText: text => {
      const next = appendDictation(valueRef.current, text);
      onChangeRef.current(next);
    },
    onError: message => {
      toast.error(message);
    },
  });

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) {
      return;
    }

    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  const canSend = !disabled && !busy && (canSubmit ?? value.trim().length > 0);

  const triggerSubmit = useCallback(() => {
    if (!canSend) {
      return;
    }
    onSubmit();
  }, [canSend, onSubmit]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key !== "Enter" || event.shiftKey) {
        return;
      }

      // Block submission while an IME candidate or composition session is active.
      if (isImeComposing(event)) {
        return;
      }

      // Allow touch/coarse-pointer users to insert newlines with Enter unless disabled.
      if (deferEnterSubmitOnCoarsePointer && isCoarsePointerDevice()) {
        return;
      }

      event.preventDefault();
      triggerSubmit();
    },
    [deferEnterSubmitOnCoarsePointer, triggerSubmit]
  );

  const currentModel = models.find(model => model.id === modelId) ?? models[0];

  return (
    <div
      role="group"
      aria-label="বার্তা পাঠানোর ঘর"
      className="rounded-3xl border border-[#dce6dd] bg-white p-2 shadow-[0_8px_28px_rgba(22,55,38,.06)] focus-within:border-[#176b4b]"
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <textarea
        id={inputId}
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={event => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        className="block max-h-[200px] w-full resize-none bg-transparent px-3 pb-1 pt-2 text-base leading-7 text-[#1d3028] outline-none placeholder:text-[#8a978f]"
      />
      <div className="flex items-center gap-1">
        {actions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="কাজের অপশন যুক্ত করুন"
                className="grid h-11 w-11 place-items-center rounded-full text-[#42594b] hover:bg-[#f1f5f1]"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-72">
              {actions.map(action => {
                const Icon = action.icon;
                return (
                  <DropdownMenuItem
                    key={action.id}
                    onSelect={action.onSelect}
                    className="min-h-11 gap-3"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-medium">{action.label}</span>
                      {action.description && (
                        <span className="text-xs text-[#718078]">{action.description}</span>
                      )}
                    </span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {currentModel && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`মডেল বদলান, বর্তমান: ${currentModel.label}`}
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-[#42594b] hover:bg-[#f1f5f1]"
              >
                <span className="max-w-[10rem] truncate">{currentModel.label}</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-72">
              <DropdownMenuLabel>মডেল বাছাই করুন</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={modelId} onValueChange={onModelChange}>
                {models.map(model => (
                  <DropdownMenuRadioItem
                    key={model.id}
                    value={model.id}
                    className="min-h-11"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-medium">{model.label}</span>
                      {model.hint && (
                        <span className="text-xs text-[#718078]">{model.hint}</span>
                      )}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <div className="flex-1" />
        {speech.supported && (
          <button
            type="button"
            onClick={speech.toggle}
            aria-pressed={speech.listening}
            aria-label={speech.listening ? "ভয়েস ইনপুট বন্ধ করুন" : "ভয়েসে লিখুন"}
            className={
              "grid h-11 w-11 place-items-center rounded-full hover:bg-[#f1f5f1] " +
              (speech.listening ? "bg-[#fde8e8] text-[#b42318]" : "text-[#42594b]")
            }
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {busy && onStop ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="থামান"
            className="grid h-11 w-11 place-items-center rounded-full bg-[#1d3028] text-white"
          >
            <Square className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={triggerSubmit}
            disabled={!canSend}
            aria-label="পাঠান"
            className="grid h-11 w-11 place-items-center rounded-full bg-[#176b4b] text-white transition disabled:bg-[#cfd9d2]"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {speech.listening ? "শোনা হচ্ছে" : ""}
      </p>
    </div>
  );
}
