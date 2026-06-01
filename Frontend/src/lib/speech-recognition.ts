export type SpeechToTextError = {
  message: string;
};

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as any;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as SpeechRecognitionCtor | null;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  return !!getSpeechRecognitionCtor();
}

export function createSpeechRecognizer(opts: {
  lang?: string;
  onText: (text: string) => void;
  onError?: (err: SpeechToTextError) => void;
  onEnd?: () => void;
}): { start: () => void; stop: () => void } {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    throw new Error("Speech recognition is not supported in this browser.");
  }

  const rec = new Ctor();
  rec.continuous = false;
  rec.interimResults = false;
  rec.lang = opts.lang ?? "en-US";

  rec.onresult = (event: any) => {
    const text = event?.results?.[0]?.[0]?.transcript;
    if (typeof text === "string" && text.trim()) {
      opts.onText(text.trim());
    }
  };

  rec.onerror = (event: any) => {
    const message =
      (typeof event?.error === "string" && event.error) ||
      (typeof event?.message === "string" && event.message) ||
      "Speech recognition error";
    opts.onError?.({ message });
  };

  rec.onend = () => {
    opts.onEnd?.();
  };

  return {
    start: () => rec.start(),
    stop: () => rec.stop(),
  };
}

