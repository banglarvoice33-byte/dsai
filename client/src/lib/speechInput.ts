export type SpeechAlternative = { transcript: string };
export type SpeechResultLike = { isFinal: boolean; 0: SpeechAlternative };
export type SpeechEventLike = { resultIndex: number; results: ArrayLike<SpeechResultLike> };

export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionConstructor = new () => RecognitionLike;

export function getSpeechRecognitionConstructor(scope: unknown): RecognitionConstructor | null {
  const candidate = scope as
    | { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
    | null
    | undefined;
  return candidate?.SpeechRecognition ?? candidate?.webkitSpeechRecognition ?? null;
}

export function finalTranscript(event: SpeechEventLike): string {
  let text = "";
  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    if (result.isFinal) text += result[0].transcript;
  }
  return text.trim();
}

export function appendDictation(current: string, spoken: string): string {
  const addition = spoken.trim();
  if (!addition) return current;
  if (!current) return addition;
  return /\s$/.test(current) ? current + addition : current + " " + addition;
}

export function speechErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "মাইক্রোফোন ব্যবহারের অনুমতি দেওয়া হয়নি।";
    case "no-speech":
      return "কোনো কথা শোনা যায়নি। আবার চেষ্টা করুন।";
    case "audio-capture":
      return "মাইক্রোফোন পাওয়া যায়নি।";
    case "network":
      return "ভয়েস সেবায় সংযোগ করা যায়নি।";
    case "aborted":
      return "";
    default:
      return "ভয়েস ইনপুট চালু করা যায়নি।";
  }
}
