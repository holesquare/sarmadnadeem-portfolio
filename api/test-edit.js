/**
 * Vercel Serverless Function: POST /api/test-edit
 * Handles Free 15-Photo Test Edit inquiries from sarmadnadeem.com
 * Sends email via Resend (https://resend.com) when RESEND_API_KEY is configured.
 */

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, message: 'Method not allowed.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    // Honeypot anti-spam trap
    if (body.website_url_hp && String(body.website_url_hp).trim() !== '') {
      return res.status(200).json({
        ok: true,
        message: 'Thank you! Your request has been received.',
      });
    }

    const studioName = String(body.studio_name || '').trim().slice(0, 140);
    const studioEmail = String(body.studio_email || '').trim().slice(0, 160);
    const sampleLink = String(body.sample_link || '').trim().slice(0, 500);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!studioName || !emailRegex.test(studioEmail)) {
      return res.status(400).json({
        ok: false,
        message: 'Please enter your studio name and a valid work email address.',
      });
    }

    const apiKey = process.env.RESEND_API_KEY;
    const recipient = process.env.RECIPIENT_EMAIL || 'hello@sarmadnadeem.com';
    const fromEmail = process.env.FROM_EMAIL || 'Sarmad Nadeem Portfolio <onboarding@resend.dev>';

    if (!apiKey) {
      console.warn('RESEND_API_KEY is not configured. Logged submission:', {
        studioName,
        studioEmail,
        sampleLink,
      });
      return res.status(200).json({
        ok: true,
        message:
          'Request received! Expect a reply within 12 hours to begin your complimentary 15-photo test edit.',
      });
    }

    const textBody = [
      'New Free Test Edit Request — sarmadnadeem.com',
      '==============================================',
      `Studio Name: ${studioName}`,
      `Work Email: ${studioEmail}`,
      `Link to 10–15 RAWs & 3–5 Reference Images: ${sampleLink || 'Will send after reply'}`,
    ].join('\n');

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        reply_to: studioEmail,
        subject: `[Free Test Edit] ${studioName}`,
        text: textBody,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      console.error('Resend API error:', resendRes.status, errText);
      return res.status(502).json({
        ok: false,
        message:
          'Could not deliver right now. Please email hello@sarmadnadeem.com directly and I will reply promptly.',
      });
    }

    return res.status(200).json({
      ok: true,
      message:
        'Request received! I’ll review your details and reply within 12 hours to begin your complimentary 15-photo test edit.',
    });
  } catch (err) {
    console.error('Test edit handler error:', err);
    return res.status(500).json({
      ok: false,
      message: 'Something went wrong. Please email hello@sarmadnadeem.com directly.',
    });
  }
}
