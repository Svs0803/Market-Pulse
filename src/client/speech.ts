export const speechSynthesisSupported = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

const STORAGE_KEY = 'mp_voice';

/** Names installed by macOS, iOS, Windows, Android and Chrome that are female. */
const FEMALE_HINTS =
  /samantha|kathy|karen|moira|tessa|fiona|serena|victoria|susan|kate|allison|ava|nicky|joelle|zoe|paula|sonia|libby|natasha|emily|amber|ashley|cora|elizabeth|sara|nancy|aria|jenny|zira|michelle|eva|hazel|mia|salli|joanna|amy|olivia|emma|sophie|chloe|isabella|freya|ruth|danielle|flo|sandy|shelley|female|woman|google us english/i;

/**
 * Roughly Edith: an American female voice, dry and precise rather than warm.
 * American voices lead so the delivery matches hers; other accents are the fallbacks.
 */
const PREFERRED = [
  'Samantha',
  'Kathy',
  'Google US English',
  'Microsoft Aria Online',
  'Microsoft Jenny Online',
  'Ava',
  'Allison',
  'Susan',
  'Zoe',
  'Nicky',
  'Sandy (English (United States))',
  'Flo (English (United States))',
  'Shelley (English (United States))',
  'Karen',
  'Moira',
  'Serena',
  'Victoria',
  'Tessa',
  'Fiona',
  'Microsoft Zira',
];

export type VoiceOption = { name: string; uri: string; lang: string };

export const EDITH_SAMPLE =
  "Good evening. I'm Edith. Your watchlist is green across the board, but I'd hold here until the volume confirms it.";

function prefersFemale(name: string): boolean {
  return FEMALE_HINTS.test(name);
}

function rank(name: string): number {
  const index = PREFERRED.findIndex((hit) => name.includes(hit));
  return index === -1 ? 100 : index;
}

/** The female voices installed on this machine, best match first. */
export function listVoiceOptions(): VoiceOption[] {
  if (!speechSynthesisSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return [];

  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  const female = english.filter((v) => prefersFemale(v.name));
  const pool = female.length ? female : english.length ? english : voices;

  const seen = new Set<string>();
  return pool
    .slice()
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .filter((v) => {
      if (seen.has(v.voiceURI)) return false;
      seen.add(v.voiceURI);
      return true;
    })
    .map((v) => ({ name: v.name, uri: v.voiceURI, lang: v.lang }));
}

export function getStoredVoice(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredVoice(uri: string | null) {
  try {
    if (uri) localStorage.setItem(STORAGE_KEY, uri);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage may be blocked; the pick simply won't persist */
  }
}

export function resolveVoice(preferredUri?: string | null): SpeechSynthesisVoice | null {
  if (!speechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const uri = preferredUri ?? getStoredVoice();
  if (uri) {
    const chosen = voices.find((v) => v.voiceURI === uri);
    if (chosen) return chosen;
  }
  for (const name of PREFERRED) {
    const hit = voices.find((v) => v.name.includes(name));
    if (hit) return hit;
  }
  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  return english.find((v) => prefersFemale(v.name)) ?? english[0] ?? voices[0];
}

export function primeVoices() {
  if (!speechSynthesisSupported()) return;
  window.speechSynthesis.getVoices();
}

export function stopSpeech() {
  if (!speechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}

/* ---------- neural voice (server-rendered, e.g. en-US-JennyNeural) ---------- */

async function fetchSpeech(text: string): Promise<string> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Neural voice unavailable (${res.status})`);
  const blob = await res.blob();
  if (!blob.size) throw new Error('Empty audio');
  return URL.createObjectURL(blob);
}

/** Plays the sample line in the neural voice. Silent on failure. */
export function previewNeural(sample = EDITH_SAMPLE): void {
  fetchSpeech(sample)
    .then((url) => {
      const el = new Audio(url);
      const done = () => URL.revokeObjectURL(url);
      el.onended = done;
      el.onerror = done;
      void el.play().catch(done);
    })
    .catch(() => undefined);
}

/**
 * Streams each bubble from the server's neural voice and advances the captions as
 * the audio plays. Falls back to the browser voices if the server cannot synthesize.
 */
export function speakBubblesNeural(bubbles: string[], opts: SpeakOptions): () => void {
  if (!bubbles.length) {
    opts.onDone();
    return () => {};
  }
  if (opts.muted) {
    bubbles.forEach((_, i) => opts.onBubble(i));
    opts.onDone();
    return () => {};
  }

  let cancelled = false;
  let finished = false;
  let audio: HTMLAudioElement | null = null;
  let innerCancel: (() => void) | null = null;
  const urls: string[] = [];

  const finish = () => {
    if (finished) return;
    finished = true;
    opts.onDone();
  };

  const fallback = (from: number) => {
    if (cancelled || finished) return;
    innerCancel = speakBubbles(bubbles.slice(from), {
      muted: false,
      onBubble: (i) => opts.onBubble(from + i),
      onDone: finish,
    });
  };

  const run = async () => {
    let next = fetchSpeech(bubbles[0]);
    next.catch(() => undefined);

    for (let index = 0; index < bubbles.length; index++) {
      let url: string;
      try {
        url = await next;
      } catch {
        fallback(index);
        return;
      }
      if (cancelled) {
        URL.revokeObjectURL(url);
        return;
      }
      urls.push(url);

      // Warm the next line while this one plays so the gaps stay short.
      next = index + 1 < bubbles.length ? fetchSpeech(bubbles[index + 1]) : Promise.resolve('');
      next.catch(() => undefined);

      const el = new Audio(url);
      audio = el;
      let started = false;
      await new Promise<void>((resolve) => {
        let settled = false;
        const settle = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        el.onplaying = () => {
          started = true;
          if (!cancelled) opts.onBubble(index);
        };
        el.onended = settle;
        el.onerror = settle;
        el.play().catch(settle);
        // Never hang a reply on a stalled element.
        window.setTimeout(settle, 20_000);
      });
      audio = null;

      if (cancelled) return;
      if (!started) {
        fallback(index);
        return;
      }
    }
    finish();
  };

  void run();

  return () => {
    cancelled = true;
    audio?.pause();
    innerCancel?.();
    urls.forEach((url) => URL.revokeObjectURL(url));
    finish();
  };
}

/** Speaks a short line in the chosen (or default) voice so a pick can be heard. */
export function previewVoice(uri?: string | null) {
  if (!speechSynthesisSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = resolveVoice(uri);
  const u = new SpeechSynthesisUtterance(EDITH_SAMPLE);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  }
  u.rate = 0.99;
  u.pitch = 1.02;
  u.volume = 1;
  synth.speak(u);
}

/** Splits a reply into subtitle-sized sentences. */
export function splitBubbles(text: string, maxLength = 150): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const sentences = cleaned.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) ?? [cleaned];
  const bubbles: string[] = [];
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length <= maxLength && bubbles.length && (bubbles.at(-1)!.length + sentence.length) < maxLength) {
      bubbles[bubbles.length - 1] = `${bubbles.at(-1)} ${sentence}`;
    } else if (sentence.length > maxLength * 1.6) {
      const words = sentence.split(' ');
      let chunk = '';
      for (const word of words) {
        if ((chunk + ' ' + word).trim().length > maxLength && chunk) {
          bubbles.push(chunk.trim());
          chunk = word;
        } else {
          chunk = `${chunk} ${word}`.trim();
        }
      }
      if (chunk.trim()) bubbles.push(chunk.trim());
    } else {
      bubbles.push(sentence);
    }
  }
  return bubbles.length ? bubbles : [cleaned];
}

export type SpeakOptions = {
  muted: boolean;
  onBubble: (index: number) => void;
  onDone: () => void;
};

/**
 * Speaks bubbles in order and reports each one as it starts, so the subtitles
 * stay in sync with the voice. Falls back to showing everything if the
 * browser refuses to speak.
 */
export function speakBubbles(bubbles: string[], opts: SpeakOptions): () => void {
  if (!bubbles.length) {
    opts.onDone();
    return () => {};
  }

  if (!speechSynthesisSupported() || opts.muted) {
    bubbles.forEach((_, i) => opts.onBubble(i));
    opts.onDone();
    return () => {};
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  let cancelled = false;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    opts.onDone();
  };

  const revealAll = () => {
    if (cancelled) return;
    bubbles.forEach((_, i) => opts.onBubble(i));
  };

  // Some browsers silently fail; make sure captions still appear.
  const safety = window.setTimeout(revealAll, 1600);
  const voice = resolveVoice();

  bubbles.forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.rate = 0.99;
    u.pitch = 1.02;
    u.volume = 1;
    u.onstart = () => {
      if (cancelled) return;
      window.clearTimeout(safety);
      opts.onBubble(i);
    };
    u.onend = () => {
      if (i === bubbles.length - 1) finish();
    };
    u.onerror = () => {
      if (i === bubbles.length - 1) finish();
    };
    synth.speak(u);
  });

  return () => {
    cancelled = true;
    window.clearTimeout(safety);
    synth.cancel();
    finish();
  };
}
