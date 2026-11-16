import 'server-only';

/**
 * Emails the team when a contact message arrives, through Resend's HTTP API (no SDK needed). Optional: without
 * RESEND_API_KEY and CONTACT_NOTIFY_TO nothing is sent and the message is still saved. Plain text only, so nothing a
 * visitor types can turn into HTML in the inbox.
 */
export async function notifyContact(msg: { name: string; email: string; message: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.CONTACT_NOTIFY_TO?.trim();
  if (!key || !to) return;
  // Resend's shared test sender works before your own domain is verified, but only delivers to your Resend account's address.
  const from = process.env.CONTACT_NOTIFY_FROM?.trim() || 'BoshPlus website <onboarding@resend.dev>';
  // No line breaks in the subject (header injection), and keep it short.
  const name = msg.name.replace(/[\r\n]+/g, ' ').slice(0, 80);
  const subject = `New message from ${name}`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: to.split(',').map((s) => s.trim()).filter(Boolean),
        reply_to: msg.email,
        subject,
        text: `${msg.message}\n\n— ${name} <${msg.email}>\nSent from the contact form on the BoshPlus website.`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error('[notify] Resend refused:', res.status, (await res.text().catch(() => '')).slice(0, 200));
  } catch (e) {
    // The message is already saved; a failed email is logged, never shown to the visitor.
    console.error('[notify]', e instanceof Error ? e.message : e);
  }
}
