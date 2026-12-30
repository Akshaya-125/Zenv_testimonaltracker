import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { referralLookupSchema } from '../validation';
import { lookupActiveReferral } from '../referrals';

export const referralsRoute = new Hono();

// Public lookup: signup page calls this after email regex validation.
referralsRoute.get(
  '/lookup',
  zValidator('query', referralLookupSchema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'Invalid email address', details: result.error.flatten() },
        400,
      );
    }
  }),
  async (c) => {
    const { email } = c.req.valid('query');
    const invite = await lookupActiveReferral(email);

    if (!invite) {
      return c.json({ referred: false });
    }

    return c.json({
      referred: true,
      referralCode: invite.code,
      referralId: invite.code,
      referredBy: invite.referredBy,
      referredByName: invite.referredBy,
      expiresAt: invite.expiresAt,
    });
  },
);
