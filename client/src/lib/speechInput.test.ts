import { describe, expect, it } from "vitest";
import {
  appendDictation,
  finalTranscript,
  getSpeechRecognitionConstructor,
  speechErrorMessage,
  type RecognitionConstructor,
} from "./speechInput";

describe("speech input helpers", () => {
  it("prefers the standard constructor, falls back to the webkit one, and is null when neither exists", () => {
    const standard = class {} as unknown as RecognitionConstructor;
    const prefixed = class {} as unknown as RecognitionConstructor;
    expect(getSpeechRecognitionConstructor({ SpeechRecognition: standard, webkitSpeechRecognition: prefixed })).toBe(standard);
    expect(getSpeechRecognitionConstructor({ webkitSpeechRecognition: prefixed })).toBe(prefixed);
    expect(getSpeechRecognitionConstructor({})).toBe(null);
    expect(getSpeechRecognitionConstructor(undefined)).toBe(null);
  });

  it("collects only final results, starting at resultIndex", () => {
    const results = [
      { isFinal: true, 0: { transcript: "পুরোনো " } },
      { isFinal: false, 0: { transcript: "অসমাপ্ত" } },
      { isFinal: true, 0: { transcript: " নতুন কথা " } },
    ];
    expect(finalTranscript({ resultIndex: 1, results })).toBe("নতুন কথা");
    expect(finalTranscript({ resultIndex: 0, results: results.slice(1, 2) })).toBe("");
  });

  it("joins dictation to the draft with exactly one space", () => {
    expect(appendDictation("", " হ্যালো ")).toBe("হ্যালো");
    expect(appendDictation("আমার", "নথি")).toBe("আমার নথি");
    expect(appendDictation("আমার ", "নথি")).toBe("আমার নথি");
    expect(appendDictation("আমার\n", "নথি")).toBe("আমার\nনথি");
    expect(appendDictation("খসড়া", "   ")).toBe("খসড়া");
  });

  it("maps browser error codes to Bengali messages and stays silent on a deliberate stop", () => {
    expect(speechErrorMessage("aborted")).toBe("");
    expect(speechErrorMessage("not-allowed")).toBe(speechErrorMessage("service-not-allowed"));
    expect(speechErrorMessage("no-speech")).not.toBe(speechErrorMessage("audio-capture"));
    expect(speechErrorMessage("something-new")).not.toBe("");
  });
});
