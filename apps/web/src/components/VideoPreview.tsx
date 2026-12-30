import { useEffect, useState } from 'react';
import { getVideoEmbed } from '../lib/video';
import { Skeleton } from './Skeleton';

interface VideoPreviewProps {
  url: string | null | undefined;
  compact?: boolean;
}

export function VideoPreview({ url, compact = false }: VideoPreviewProps) {
  const embed = getVideoEmbed(url);
  const [failed, setFailed] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailed(false);
  }, [embed?.src, embed?.kind]);

  if (!embed) return null;

  const showFrameSkeleton = loadedSrc !== embed.src;

  if (embed.kind === 'iframe') {
    return (
      <div className={'video-preview' + (compact ? ' compact' : '')}>
        <div className="video-preview-head">
          <span className="video-preview-dot" aria-hidden="true" />
          {embed.label}
        </div>
        <div className="video-frame" aria-busy={showFrameSkeleton}>
          <iframe
            key={embed.src}
            src={embed.src}
            title={`${embed.label} preview`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setLoadedSrc(embed.src)}
          />
          {showFrameSkeleton && <Skeleton className="video-frame-skel" />}
        </div>
        <p className="video-link-text">
          If it doesn’t play here, <a href={url || embed.src} target="_blank" rel="noreferrer noopener">open the video in a new tab</a>.
        </p>
      </div>
    );
  }

  if (embed.kind === 'file') {
    return (
      <div className={'video-preview' + (compact ? ' compact' : '')}>
        <div className="video-preview-head">
          <span className="video-preview-dot" aria-hidden="true" />
          {embed.label}
        </div>
        <div className="video-frame video-frame-file" aria-busy={showFrameSkeleton && !failed}>
          <video
            key={embed.src}
            src={embed.src}
            controls
            preload="metadata"
            playsInline
            onError={() => setFailed(true)}
            onLoadedMetadata={() => {
              setFailed(false);
              setLoadedSrc(embed.src);
            }}
          />
          {showFrameSkeleton && !failed && <Skeleton className="video-frame-skel" />}
        </div>
        {failed && (
          <p className="video-link-text">
            Couldn’t play this video inline (the file may be unavailable or in an unsupported format).{' '}
            <a href={embed.src} target="_blank" rel="noreferrer noopener">Open the video</a>.
          </p>
        )}
        {!failed && (
          <p className="video-link-text">
            Use the player controls to play. <a href={embed.src} target="_blank" rel="noreferrer noopener">Open video in new tab</a>.
          </p>
        )}
      </div>
    );
  }

  // Unknown host: try playing as a direct video file; fall back to a link if it fails.
  return (
    <div className={'video-preview' + (compact ? ' compact' : '')}>
      <div className="video-preview-head">
        <span className="video-preview-dot" aria-hidden="true" />
        Video preview
      </div>
      <div className="video-frame video-frame-file" aria-busy={showFrameSkeleton && !failed}>
        {!failed ? (
          <>
            <video
              key={embed.src}
              src={embed.src}
              controls
              preload="metadata"
              playsInline
              onError={() => setFailed(true)}
              onLoadedMetadata={() => setLoadedSrc(embed.src)}
            />
            {showFrameSkeleton && <Skeleton className="video-frame-skel" />}
          </>
        ) : (
          <div className="video-unavailable">
            <p className="video-link-text" style={{ paddingTop: 0 }}>
              This link can’t be embedded or played inline.
            </p>
            <p className="video-link-text" style={{ paddingTop: 8 }}>
              <a href={embed.src} target="_blank" rel="noreferrer noopener">Open the video in a new tab</a>
            </p>
          </div>
        )}
      </div>
      {!failed && (
        <p className="video-link-text">
          If it doesn’t play here, <a href={embed.src} target="_blank" rel="noreferrer noopener">open the video in a new tab</a>.
        </p>
      )}
      <p className="video-link-url">{embed.src}</p>
    </div>
  );
}
