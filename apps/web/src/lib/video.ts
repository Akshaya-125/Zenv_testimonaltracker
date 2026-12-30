export type VideoEmbed =
  | {
      kind: 'iframe';
      src: string;
      label: string;
    }
  | {
      kind: 'file';
      src: string;
      label: string;
    }
  | {
      kind: 'link';
      src: string;
      label: string;
    };

function normalizeUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProtocol);
  } catch {
    return null;
  }
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'www.youtube.com') {
    const id = url.searchParams.get('v');
    if (id) return id;

    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'embed' && parts[1]) return parts[1];
    if (parts[0] === 'shorts' && parts[1]) return parts[1];
    if (parts[0] === 'live' && parts[1]) return parts[1];
  }

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    if (id) return id;
  }

  return null;
}

function vimeoId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const id = parts[parts.length - 1];
  return id && /^\d+$/.test(id) ? id : null;
}

function loomEmbed(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  if (host !== 'loom.com') return null;

  // loom.com/share/:id or loom.com/embed/:id
  const parts = url.pathname.split('/').filter(Boolean);
  if ((parts[0] === 'share' || parts[0] === 'embed') && parts[1]) {
    return `https://www.loom.com/embed/${parts[1]}`;
  }
  return null;
}

function googleDriveEmbed(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  if (host !== 'drive.google.com' && host !== 'docs.google.com') return null;

  // /file/d/<id>/view, /file/d/<id>/preview, /open?id=<id>, /uc?id=<id>
  const parts = url.pathname.split('/').filter(Boolean);
  const fileIdx = parts.indexOf('d');
  if (parts[0] === 'file' && fileIdx === 1 && parts[2]) {
    return `https://drive.google.com/file/d/${parts[2]}/preview`;
  }

  const id = url.searchParams.get('id');
  if (id && (parts[0] === 'open' || parts[0] === 'uc' || url.pathname.startsWith('/file/d/'))) {
    return `https://drive.google.com/file/d/${id}/preview`;
  }

  return null;
}

function directFile(url: URL): boolean {
  const pathAndQuery = `${url.pathname}${url.search}`.toLowerCase();
  if (/\.(mp4|webm|ogg|m4v|mov)(\?|$|#)/i.test(pathAndQuery)) return true;
  // Common signed/storage URLs that include format hints without a clean extension.
  if (/([?&](format|ext)=(mp4|webm|ogg|m4v|mov))/.test(pathAndQuery)) return true;
  if (url.hostname.includes('cloudinary.com') && pathAndQuery.includes('/video/upload/')) return true;
  return false;
}

export function getVideoEmbed(value: string | null | undefined): VideoEmbed | null {
  if (!value) return null;
  const url = normalizeUrl(value);
  if (!url) return null;

  const ytId = youtubeId(url);
  if (ytId) {
    return {
      kind: 'iframe',
      src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}`,
      label: 'YouTube video',
    };
  }

  const vId = vimeoId(url);
  if (vId) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${encodeURIComponent(vId)}`,
      label: 'Vimeo video',
    };
  }

  const loomSrc = loomEmbed(url);
  if (loomSrc) {
    return {
      kind: 'iframe',
      src: loomSrc,
      label: 'Loom video',
    };
  }

  const driveSrc = googleDriveEmbed(url);
  if (driveSrc) {
    return {
      kind: 'iframe',
      src: driveSrc,
      label: 'Google Drive video',
    };
  }

  if (directFile(url)) {
    return {
      kind: 'file',
      src: url.toString(),
      label: 'Video file',
    };
  }

  return {
    kind: 'link',
    src: url.toString(),
    label: url.hostname.replace(/^www\./, ''),
  };
}
