import { stat } from 'fs/promises';
import { createReadStream } from 'fs';
import { Readable } from 'stream';
import { Hono } from 'hono';
import { uploadFile, uploadPathFor, isUploadsConfigured, type UploadKind } from '../uploads';
import { optionalAuth } from '../middleware';

export const uploadsRoute = new Hono();

uploadsRoute.use('*', optionalAuth);

uploadsRoute.post('/:kind', async (c) => {
  const kind = c.req.param('kind') as UploadKind;
  if (kind !== 'video' && kind !== 'consent' && kind !== 'avatar') {
    return c.json({ error: 'Invalid upload kind' }, 400);
  }
  if (!isUploadsConfigured()) {
    return c.json({ error: 'File uploads are not configured' }, 503);
  }

  try {
    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return c.json({ error: 'No file provided' }, 400);
    }
    const result = await uploadFile(file, kind);
    return c.json(result, 201);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Upload failed' }, 400);
  }
});

// Serve locally stored uploads (photos/consent proof and videos).
// Path is restricted to kind/YYYY-MM-DD/<uuid>-<name> written by uploadFile().
// Supports Range requests so <video> playback/seeking works reliably.
uploadsRoute.get('/files/:kind/:date/:fileName', async (c) => {
  const kind = c.req.param('kind') as UploadKind;
  const date = c.req.param('date');
  const fileName = c.req.param('fileName');
  if (kind !== 'video' && kind !== 'consent' && kind !== 'avatar') {
    return c.notFound();
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[\w.\-]+$/.test(fileName)) {
    return c.notFound();
  }

  const key = `${kind}/${date}/${fileName}`;
  const filePath = uploadPathFor(kind, key);
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) return c.notFound();

    const ext = fileName.split('.').pop()?.toLowerCase();
    const contentTypes: Record<string, string> = {
      mp4: 'video/mp4', webm: 'video/webm', ogg: 'video/ogg', mov: 'video/quicktime', m4v: 'video/x-m4v',
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
    };
    const contentType = contentTypes[ext || ''] || 'application/octet-stream';
    const size = fileStat.size;
    const range = c.req.header('range');

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      }
      const start = match[1] === '' ? 0 : Number(match[1]);
      const endRequested = match[2] === '' ? size - 1 : Number(match[2]);
      if (Number.isNaN(start) || Number.isNaN(endRequested) || start > endRequested || start >= size) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      }
      const end = Math.min(endRequested, size - 1);
      const nodeStream = createReadStream(filePath, { start, end });
      const body = Readable.toWeb(nodeStream) as unknown as ReadableStream;
      return new Response(body, {
        status: 206,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000',
        },
      });
    }

    const nodeStream = createReadStream(filePath);
    const body = Readable.toWeb(nodeStream) as unknown as ReadableStream;
    return new Response(body, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(size),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000',
      },
    });
  } catch {
    return c.notFound();
  }
});
