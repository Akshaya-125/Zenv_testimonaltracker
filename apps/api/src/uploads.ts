import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

export type UploadKind = 'video' | 'consent' | 'avatar';

const MIME_MAP: Record<UploadKind, string[]> = {
  video: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-m4v'],
  consent: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'],
  avatar: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
};

export function isUploadsConfigured(): boolean {
  return true;
}

function uploadsDir(): string {
  return process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.resolve(process.cwd(), 'uploads');
}

export function uploadPathFor(kind: UploadKind, key: string): string {
  return path.join(uploadsDir(), key);
}

function cleanFileName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100) || 'file';
}

export async function uploadFile(
  file: File,
  kind: UploadKind,
): Promise<{ url: string; key: string; fileName: string; mimeType: string; size: number }> {
  const allowed = MIME_MAP[kind];
  if (!allowed.includes(file.type)) {
    throw new Error(`Unsupported ${kind} file type. Allowed: ${allowed.join(', ')}`);
  }

  const maxBytes = kind === 'video' ? 5 * 1024 * 1024 : kind === 'avatar' ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    const label = kind === 'video' ? 'Video' : kind === 'avatar' ? 'Profile photo' : 'Consent proof';
    throw new Error(
      kind === 'video'
        ? 'Video must be 5 MB or smaller.'
        : `${label} file is too large.`,
    );
  }

  const key = `${kind}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}-${cleanFileName(file.name)}`;
  const target = uploadPathFor(kind, key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, new Uint8Array(await file.arrayBuffer()));

  const apiUrl = (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, '');

  return {
    url: `${apiUrl}/api/uploads/files/${key}`,
    key,
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
  };
}
