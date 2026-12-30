import { Hono } from 'hono';
import { cacheStats, invalidateCache } from '../cache';
import { requireAdmin, requireAdminRole, requireAuth } from '../middleware';

export const cacheRoute = new Hono();

cacheRoute.use('*', requireAuth);
cacheRoute.use('*', requireAdmin);

cacheRoute.get('/', (c) => c.json(cacheStats()));

cacheRoute.post('/clear', requireAdminRole('super_admin'), (c) => {
  invalidateCache();
  return c.json({ ok: true, stats: cacheStats() });
});
