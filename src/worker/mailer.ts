import type { Env } from './env';

/**
 * Sends the sign-up verification code.
 *
 * With no email provider configured (the default for local development) the code is
 * written to the Worker log and the API hands it back to the browser so the flow can
 * still be completed. Configure RESEND_API_KEY (and optionally EMAIL_FROM) to deliver
 * a real email; the code is then never returned by the API.
 */
export async function sendSignupCode(env: Env, email: string, code: string): Promise<boolean> {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[marketpulse] verification code for ${email}: ${code}`);
    return false;
  }

  const minutes = 10;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM ?? 'MarketPulse <onboarding@resend.dev>',
        to: [email],
        subject: `${code} is your MarketPulse verification code`,
        text: `Your MarketPulse verification code is ${code}. It expires in ${minutes} minutes.\n\nIf you did not create an account, you can ignore this email.`,
        html: `<div style="font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0e14;padding:32px;color:#e6edf7">
  <p style="margin:0 0 16px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#8b97ad">MarketPulse</p>
  <p style="margin:0 0 12px;font-size:15px">Your verification code is</p>
  <p style="margin:0 0 16px;font-size:34px;letter-spacing:.32em;font-weight:700;color:#4ade80">${code}</p>
  <p style="margin:0;font-size:13px;color:#8b97ad">It expires in ${minutes} minutes. If you did not create an account, ignore this email.</p>
</div>`,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('[marketpulse] email provider rejected the message', res.status, detail.slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.error('[marketpulse] email send failed', err);
    return false;
  }
}
