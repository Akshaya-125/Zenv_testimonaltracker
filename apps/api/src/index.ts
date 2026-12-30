import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { submissionsRoute } from './routes/submissions.js';
import { adminRoute } from './routes/admin.js';
import { authRoute } from './routes/auth.js';
import { candidateRoute } from './routes/candidate.js';
import { uploadsRoute } from './routes/uploads.js';
import { referralsRoute } from './routes/referrals.js';
import { reviewsRoute } from './routes/reviews.js';
import { feedRoute } from './routes/feed.js';
import { reportsRoute } from './routes/reports.js';
import { adminContentReportsRoute } from './routes/adminContentReports.js';
import { sweepExpiredTakedowns } from './moderation.js';
import { cacheRoute } from './routes/cache.js';
import { invalidateCache } from './cache.js';

const app = new Hono();

const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';

app.use('*', logger());
app.use(
  '/api/*',
  cors({
    origin: corsOrigin.split(',').map((s) => s.trim()),
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  }),
);

// Any successful write invalidates cached reads so verification, takedowns,
// approvals, reactions, and report limits take effect immediately.
const MUTATION_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
app.use('/api/*', async (c, next) => {
  const shouldInvalidate = MUTATION_METHODS.has(c.req.method);
  try {
    await next();
  } finally {
    if (shouldInvalidate && c.res.status < 400) invalidateCache();
  }
});

app.get('/', (c) => c.json({ name: 'ZenV Pilot Tracker API', ok: true }));
app.get('/api/health', (c) => c.json({ ok: true, time: new Date().toISOString() }));

app.route('/api/auth', authRoute);
app.route('/api/uploads', uploadsRoute);
app.route('/api/referrals', referralsRoute);
app.route('/api/submissions', submissionsRoute);
app.route('/api/candidate', candidateRoute);
app.route('/api/reviews', reviewsRoute);
app.route('/api/feed', feedRoute);
app.route('/api/reports', reportsRoute);
app.route('/api/admin', adminRoute);
app.route('/api/admin/content-reports', adminContentReportsRoute);
app.route('/api/admin/cache', cacheRoute);

// Lazily purge taken-down content once its valid report is over 30 days old.
void sweepExpiredTakedowns();
setInterval(() => void sweepExpiredTakedowns(), 60 * 60 * 1000).unref?.();

app.notFound((c) => c.json({ error: 'Not found' }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'Internal server error' }, 500);
});

// const port = Number(process.env.PORT || 3001);

// export default {
//   port,
//   fetch: app.fetch,
// };

// console.log(`ZenV API listening on http://localhost:${port}`);
export default app;