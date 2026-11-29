import type { Env } from './env';
import { generateSecMsGec } from './secMsGec';

/**
 * Neural text-to-speech for Edith.
 *
 * Primary path: Azure Speech REST when AZURE_SPEECH_KEY + AZURE_SPEECH_REGION are set.
 * Fallback: the speech service behind Microsoft Edge's "Read Aloud", which needs no key
 * and speaks the same en-US-JennyNeural voice. That fallback is an undocumented endpoint,
 * so callers must treat a null result as "use the browser voice instead".
 */

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const SEC_MS_GEC_VERSION = '2-143.0.3650.75';
// Workers reach outbound WebSockets with fetch() + Upgrade on an https URL, not wss://.
const EDGE_ENDPOINT =
  'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';
const WIN_EPOCH_SECONDS = 11644473600;

export const DEFAULT_VOICE = 'en-US-JennyNeural';

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Anti-abuse token: checksummed SHA-256 over 5-minute-rounded Windows file-time ticks. */
function secMsGec(): string {
  return generateSecMsGec(TRUSTED_CLIENT_TOKEN);
}

const escapeXml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Edge expects the long form, e.g. (en-US, JennyNeural). Azure wants the short name. */
function edgeVoiceName(voice: string): string {
  const match = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(voice.trim());
  if (!match) return voice;
  return `Microsoft Server Speech Text to Speech Voice (${match[1]}-${match[2]}, ${match[3]})`;
}

/** Slightly slower and lower than default: Edith reads like a machine, not a host. */
function ssml(voice: string, text: string): string {
  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
    `<voice name='${voice}'><prosody pitch='-2%' rate='-4%'>${escapeXml(text)}</prosody></voice>` +
    `</speak>`
  );
}

function muid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

const stamp = () => new Date().toISOString();

function configFrame(): string {
  return (
    `X-Timestamp:${stamp()}\r\n` +
    'Content-Type:application/json; charset=utf-8\r\n' +
    'Path:speech.config\r\n\r\n' +
    JSON.stringify({
      context: {
        synthesis: {
          audio: {
            metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
          },
        },
      },
    })
  );
}

function ssmlFrame(requestId: string, voice: string, text: string): string {
  return (
    `X-RequestId:${requestId}\r\n` +
    'Content-Type:application/ssml+xml\r\n' +
    `X-Timestamp:${stamp()}\r\n` +
    'Path:ssml\r\n\r\n' +
    ssml(voice, text)
  );
}

export async function synthesizeAzure(
  env: Env,
  text: string,
  voice: string,
): Promise<Uint8Array | null> {
  const key = env.AZURE_SPEECH_KEY;
  const region = env.AZURE_SPEECH_REGION;
  if (!key || !region) return null;

  try {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'MarketPulse',
      },
      body: ssml(voice, text),
    });
    if (!res.ok) {
      console.error('[tts] azure rejected the request', res.status, (await res.text()).slice(0, 200));
      return null;
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    console.error('[tts] azure request failed', err);
    return null;
  }
}

export async function synthesizeEdge(text: string, voice: string): Promise<Uint8Array | null> {
  let ws: WebSocket | null = null;
  try {
    const url =
      `${EDGE_ENDPOINT}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
      `&Sec-MS-GEC=${secMsGec()}` +
      `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}` +
      `&ConnectionId=${crypto.randomUUID().replace(/-/g, '')}`;

    const res = await fetch(url, {
      headers: {
        Upgrade: 'websocket',
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-WebSocket-Version': '13',
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Cookie: `muid=${muid()};`,
      },
    });

    ws = res.webSocket;
    if (!ws) {
      console.error('[tts] edge handshake failed', res.status);
      return null;
    }
    ws.accept();

    const chunks: Uint8Array[] = [];
    let total = 0;

    const finished = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 15_000);
      const settle = (value: boolean) => {
        clearTimeout(timer);
        resolve(value);
      };
      ws!.addEventListener('message', (event: MessageEvent) => {
        const data = event.data;
        if (typeof data === 'string') {
          if (data.includes('Path:turn.end')) settle(true);
          return;
        }
        if (!(data instanceof ArrayBuffer)) return;
        const bytes = new Uint8Array(data);
        if (bytes.length < 2) return;
        const headerLength = (bytes[0] << 8) | bytes[1];
        const header = new TextDecoder().decode(bytes.subarray(2, 2 + headerLength));
        if (!header.includes('Path:audio')) return;
        const audio = bytes.slice(2 + headerLength);
        if (audio.length) {
          chunks.push(audio);
          total += audio.length;
        }
      });
      ws!.addEventListener('close', () => settle(false));
      ws!.addEventListener('error', () => settle(false));
    });

    ws.send(configFrame());
    ws.send(ssmlFrame(crypto.randomUUID().replace(/-/g, ''), edgeVoiceName(voice), text));

    const ok = await finished;
    if (!ok || !total) {
      console.error('[tts] edge returned no audio');
      return null;
    }

    const audio = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      audio.set(chunk, offset);
      offset += chunk.length;
    }
    return audio;
  } catch (err) {
    console.error('[tts] edge request failed', err);
    return null;
  } finally {
    try {
      ws?.close();
    } catch {
      /* already closed */
    }
  }
}

/** Azure first (when configured), then Edge. Null means the caller should use the browser voice. */
export async function synthesize(env: Env, text: string): Promise<Uint8Array | null> {
  const voice = env.TTS_VOICE?.trim() || DEFAULT_VOICE;
  return (await synthesizeAzure(env, text, voice)) ?? (await synthesizeEdge(text, voice));
}
