import { useCallback, useEffect, useRef, useState } from "react";
import { finalTranscript, getSpeechRecognitionConstructor, speechErrorMessage, type RecognitionLike } from "./speechInput";

type Options = { lang?: string; onText: (text: string) => void; onError?: (message: string) => void };

/** Browser dictation (Web Speech API). `supported` is false where the browser has no recognizer, so the UI can hide the button. */
export function useSpeechInput(options: Options) {
  const { lang = "bn-BD" } = options;
  const callbacks = useRef(options);
  callbacks.current = options;
  const recognition = useRef<RecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const supported = typeof window !== "undefined" && getSpeechRecognitionConstructor(window) !== null;

  const stop = useCallback(() => {
    recognition.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Recognizer = getSpeechRecognitionConstructor(window);
    if (!Recognizer || recognition.current) return;
    const instance = new Recognizer();
    instance.lang = lang;
    instance.continuous = false;
    instance.interimResults = false;
    instance.onresult = event => {
      const text = finalTranscript(event);
      if (text) callbacks.current.onText(text);
    };
    instance.onerror = event => {
      const message = speechErrorMessage(event.error);
      if (message) callbacks.current.onError?.(message);
    };
    instance.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    recognition.current = instance;
    try {
      instance.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setListening(false);
      callbacks.current.onError?.(speechErrorMessage(""));
    }
  }, [lang]);

  useEffect(
    () => () => {
      recognition.current?.abort();
      recognition.current = null;
    },
    [],
  );

  const toggle = useCallback(() => {
    if (recognition.current) stop();
    else start();
  }, [start, stop]);

  return { supported, listening, toggle };
}
