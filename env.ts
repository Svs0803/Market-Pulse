export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
  /** Email provider key for sign-up verification codes. Without it codes are logged and returned locally. */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** Optional Azure Speech credentials for neural Edith voice (en-US-JennyNeural). */
  AZURE_SPEECH_KEY?: string;
  AZURE_SPEECH_REGION?: string;
  /** Overrides the neural voice name; defaults to en-US-JennyNeural. */
  TTS_VOICE?: string;
}
