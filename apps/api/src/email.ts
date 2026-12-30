import nodemailer from 'nodemailer';
import { SUBMISSION_TYPE_LABELS, type ApprovalStatus, type SubmissionType } from '@zenv/shared';

interface SendSubmissionDecisionEmailInput {
  to: string;
  name: string;
  submissionType: SubmissionType;
  status: Extract<ApprovalStatus, 'approved' | 'rejected'>;
  submittedAt: Date;
  adminMessage?: string | null;
  dashboardUrl?: string;
}

interface SendReferralEmailInput {
  to: string;
  referredName: string;
  referredByName: string;
  referredByEmail: string;
  referralCode: string;
  signupUrl: string;
  expiresAt: Date;
}

interface SendVerificationEmailInput {
  to: string;
  name: string;
  verifyUrl: string;
  /** 6-digit code the person can type into the page they signed up on. */
  code?: string;
  expiresAt: Date;
}

interface SendPasswordResetEmailInput {
  to: string;
  name: string;
  code: string;
  expiresAt: Date;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isSmtpConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isResendConfigured(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function logEmailFallback(args: { to: string; subject: string; text: string }): void {
  console.info('[email:fallback] To:', args.to);
  console.info('[email:fallback] Subject:', args.subject);
  console.info('[email:fallback] Body:\n' + args.text);
}

let smtpTransport: nodemailer.Transporter | null = null;

function getSmtpTransport(): nodemailer.Transporter {
  if (!smtpTransport) {
    const port = Number(process.env.SMTP_PORT || 587);
    // Port 465 uses implicit TLS; 587 uses STARTTLS. SMTP_SECURE overrides the guess.
    const secure = process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE.toLowerCase() === 'true'
      : port === 465;
    smtpTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return smtpTransport;
}

function fromAddress(): string {
  return process.env.EMAIL_FROM || `ZenV <${process.env.SMTP_USER}>`;
}

async function sendViaSmtp(args: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  try {
    await getSmtpTransport().sendMail({
      from: fromAddress(),
      to: args.to,
      subject: args.subject,
      text: args.text,
      html: args.html,
    });
    return true;
  } catch (err) {
    console.error(`[email] SMTP delivery failed to=${args.to}:`, err);
    console.error('[email] Check SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS. For Gmail use an App Password, not your normal password.');
    logEmailFallback(args);
    return false;
  }
}

async function sendViaResend(args: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [args.to],
        subject: args.subject,
        text: args.text,
        html: args.html,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error(`[email] Resend delivery failed (${res.status}) to=${args.to}: ${body}`);
      console.error('[email] Action required: verify a domain at https://resend.com/domains and set EMAIL_FROM to an address on that domain. Resend sandbox (onboarding@resend.dev) can only send to the Resend account owner email.');
      logEmailFallback(args);
      return false;
    }

    return true;
  } catch (err) {
    console.error('[email] Resend request failed:', err);
    logEmailFallback(args);
    return false;
  }
}

/** Provider order: SMTP (any recipient) -> Resend -> console log (dev only). */
async function sendEmail(args: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  if (isSmtpConfigured()) return sendViaSmtp(args);
  if (isResendConfigured()) return sendViaResend(args);

  console.info('[email:dev] Email not sent: configure SMTP_* (or RESEND_API_KEY + EMAIL_FROM) in apps/api/.env.');
  logEmailFallback(args);
  return false;
}

/** Sent when an admin approves or rejects a submission. */
export async function sendSubmissionDecisionEmail(input: SendSubmissionDecisionEmailInput): Promise<boolean> {
  const approved = input.status === 'approved';
  const subject = approved
    ? 'Your ZenV submission was accepted'
    : 'Update on your ZenV submission';
  const typeLabel = SUBMISSION_TYPE_LABELS[input.submissionType] || 'submission';
  const message = input.adminMessage?.trim() || null;

  const text = [
    `Hi ${input.name},`,
    '',
    approved
      ? `Good news — your ${typeLabel} submission has been accepted by the ZenV team.`
      : `Thank you for your ${typeLabel} submission. After review, we are not able to accept it for the ZenV pilot at this time.`,
    '',
    `Submitted: ${input.submittedAt.toUTCString()}`,
    ...(message ? ['', `Message from the ZenV team: ${message}`] : []),
    '',
    ...(input.dashboardUrl ? [`You can review the status of your submissions here: ${input.dashboardUrl}`, ''] : []),
    'If you have any questions, contact your ZenV program lead.',
    '',
    '- ZenV Team',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1E2B2B;max-width:600px">
      <h2 style="color:#1F6A5A;margin:0 0 16px">${approved ? 'Your submission was accepted' : 'Update on your submission'}</h2>
      <p>Hi ${escapeHtml(input.name)},</p>
      <p>${approved
        ? `Good news — your <strong>${escapeHtml(typeLabel)}</strong> submission has been accepted by the ZenV team.`
        : `Thank you for your <strong>${escapeHtml(typeLabel)}</strong> submission. After review, we are not able to accept it for the ZenV pilot at this time.`}</p>
      <p style="color:#5A6A6A;font-size:13px">Submitted: ${escapeHtml(input.submittedAt.toUTCString())}</p>
      ${message ? `<p style="background:#F6FAF8;border-left:3px solid #1F6A5A;padding:12px 16px"><strong>Message from the ZenV team:</strong><br />${escapeHtml(message)}</p>` : ''}
      ${input.dashboardUrl ? `<p><a href="${escapeHtml(input.dashboardUrl)}" style="background:#1F6A5A;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">View your submissions</a></p>` : ''}
      <p style="color:#5A6A6A;font-size:13px">If you have any questions, contact your ZenV program lead.</p>
      <p>&#8212; ZenV Team</p>
    </div>
  `;

  return sendEmail({ to: input.to, subject, text, html });
}

/** Returns true only when the email was actually delivered to the provider. */
export async function sendReferralEmail(input: SendReferralEmailInput): Promise<boolean> {
  const subject = `${input.referredByName} referred you to ZenV`;
  const text = [
    `Hi ${input.referredName},`,
    '',
    `${input.referredByName} (${input.referredByEmail}) has referred you to the ZenV pilot program.`,
    `Your auto-generated Referral ID is ${input.referralCode}.`,
    'You can join by signing up here:',
    input.signupUrl,
    '',
    `You were referred by ${input.referredByName}. By continuing, you will join as per your consent and the program terms shown during signup.`,
    `This referral link is valid until ${input.expiresAt.toUTCString()}.`,
    '',
    'Your referral code is filled in automatically after you enter this email on the signup page.',
    '',
    '- ZenV Team',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1E2B2B;max-width:600px">
      <h2 style="color:#1F6A5A;margin:0 0 16px">You've been referred to ZenV</h2>
      <p>Hi ${escapeHtml(input.referredName)},</p>
      <p><strong>${escapeHtml(input.referredByName)}</strong> (${escapeHtml(input.referredByEmail)}) has referred you to the ZenV pilot program.</p>
      <p>You were referred by <strong>${escapeHtml(input.referredByName)}</strong>. By continuing, you will join as per your consent and the program terms shown during signup.</p>
      <p>Your auto-generated Referral ID is <strong>${escapeHtml(input.referralCode)}</strong>.</p>
      <p><a href="${escapeHtml(input.signupUrl)}" style="background:#1F6A5A;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Sign up to join</a></p>
      <p>Your referral code will be filled in automatically after you enter this email on the signup page. This referral is valid until <strong>${escapeHtml(input.expiresAt.toUTCString())}</strong>.</p>
      <p style="color:#5A6A6A;font-size:13px">If you were not expecting this email, you can ignore it.</p>
      <p>— ZenV Team</p>
    </div>
  `;

  return sendEmail({ to: input.to, subject, text, html });
}

export async function sendVerificationEmail(input: SendVerificationEmailInput): Promise<boolean> {
  const subject = 'Verify your ZenV email address';
  const codeLines = input.code
    ? ['Your verification code:', input.code, '', 'Enter this code on the ZenV sign-up page. You do not need to open the link below.', '']
    : [];
  const text = [
    `Hi ${input.name},`,
    '',
    ...codeLines,
    'Or open this link to verify your ZenV account:',
    input.verifyUrl,
    '',
    `This code and link are valid until ${input.expiresAt.toUTCString()}.`,
    '',
    'If you did not create this account, you can ignore this email.',
    '',
    '- ZenV Team',
  ].join('\n');

  const codeHtml = input.code
    ? `
      <p>Your verification code:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#E8F3EF;color:#14705D;padding:14px 20px;border-radius:10px;display:inline-block;margin:4px 0 12px">${escapeHtml(input.code)}</p>
      <p>Type this code on the ZenV sign-up page. You do not need to open the link.</p>
      <p style="color:#5A6A6A;font-size:13px">Or use the button instead:</p>`
    : '<p>Please verify your email address to activate your ZenV account.</p>';

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1E2B2B;max-width:600px">
      <h2 style="color:#1F6A5A;margin:0 0 16px">Verify your email</h2>
      <p>Hi ${escapeHtml(input.name)},</p>
      ${codeHtml}
      <p><a href="${escapeHtml(input.verifyUrl)}" style="background:#1F6A5A;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Verify email</a></p>
      <p>This code and link are valid until <strong>${escapeHtml(input.expiresAt.toUTCString())}</strong>.</p>
      <p style="color:#5A6A6A;font-size:13px">If you did not create this account, you can ignore this email.</p>
      <p>— ZenV Team</p>
    </div>
  `;

  return sendEmail({ to: input.to, subject, text, html });
}

export async function sendPasswordResetEmail(input: SendPasswordResetEmailInput): Promise<boolean> {
  const subject = 'Reset your ZenV password';
  const text = [
    `Hi ${input.name},`,
    '',
    'Your password reset code is:',
    input.code,
    '',
    `This code is valid until ${input.expiresAt.toUTCString()}.`,
    '',
    'If you did not request a password reset, you can ignore this email.',
    '',
    '- ZenV Team',
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1E2B2B;max-width:600px">
      <h2 style="color:#1F6A5A;margin:0 0 16px">Reset your ZenV password</h2>
      <p>Hi ${escapeHtml(input.name)},</p>
      <p>Enter this 6-digit code on the password reset page:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#E8F3EF;color:#14705D;padding:14px 20px;border-radius:10px;display:inline-block;margin:4px 0 12px">${escapeHtml(input.code)}</p>
      <p>This code is valid until <strong>${escapeHtml(input.expiresAt.toUTCString())}</strong>.</p>
      <p style="color:#5A6A6A;font-size:13px">If you did not request a password reset, you can ignore this email.</p>
      <p>— ZenV Team</p>
    </div>
  `;

  return sendEmail({ to: input.to, subject, text, html });
}