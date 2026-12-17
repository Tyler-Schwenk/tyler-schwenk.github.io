"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import type { ApiPhoto, ApiVideo } from "@/app/gallery/galleryApi";
import { KILN_TOKEN_KEY } from "@/app/kiln/kilnJournalApi";
import { ADMIN_TOKEN_STORAGE_KEY as KITCHEN_TOKEN_STORAGE_KEY } from "@/components/kitchen/types";
import { GUEST_TOKEN_STORAGE_KEY } from "@/components/opium-den/GuestBooth";
import { photoUrl, videoStreamUrl, videoThumbnailUrl } from "@/lib/api";
import { useAnyLoginToken } from "@/lib/useAdminAuth";

const LOGIN_TOKEN_KEYS = [ADMIN_TOKEN_STORAGE_KEY, KITCHEN_TOKEN_STORAGE_KEY, KILN_TOKEN_KEY, GUEST_TOKEN_STORAGE_KEY];
const SWIPE_MIN_PX = 50;

const ARROW_CLASS =
  "absolute top-1/2 hidden h-12 w-12 -translate-y-1/2 rounded-full bg-white/10 text-2xl text-white transition-colors hover:bg-orange-500 sm:block";

interface ViewerShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ViewerShell({ title, onClose, children }: ViewerShellProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    // above the nav button, which sits at z-9999
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[10000] flex flex-col bg-black text-white [color-scheme:dark]">
      <div className="flex items-center gap-4 px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-bold">{title}</p>
        <button onClick={onClose} aria-label="Close" className="h-11 w-11 text-3xl hover:text-orange-500">
          &times;
        </button>
      </div>
      {children}
    </div>
  );
}

interface PhotoViewerProps {
  title: string;
  photos: ApiPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/** fullscreen photos: swipe, arrow keys or the thumbnail strip to move around. */
export function PhotoViewer({ title, photos, index, onIndexChange, onClose }: PhotoViewerProps) {
  const touchStartX = useRef<number | null>(null);
  const activeThumb = useRef<HTMLButtonElement>(null);
  const next = (index + 1) % photos.length;
  const prev = (index - 1 + photos.length) % photos.length;
  const photo = photos[index];

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") onIndexChange(next);
      if (event.key === "ArrowLeft") onIndexChange(prev);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [next, prev, onIndexChange]);

  useEffect(() => {
    activeThumb.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [index]);

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const deltaPx = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaPx) < SWIPE_MIN_PX) return;
    onIndexChange(deltaPx < 0 ? next : prev);
  };

  return (
    <ViewerShell title={`${title} (${index + 1} / ${photos.length})`} onClose={onClose}>
      <div
        className="relative min-h-0 flex-1"
        onTouchStart={(event) => {
          // a second finger means pinch zoom, not a swipe
          touchStartX.current = event.touches.length === 1 ? event.touches[0].clientX : null;
        }}
        onTouchEnd={handleTouchEnd}
      >
        {/* the thumbnail shows right away and the full photo covers it once loaded */}
        <Image key={`thumb-${photo.id}`} src={photoUrl(photo.id, true)} alt="" fill className="object-contain" />
        <Image key={photo.id} src={photoUrl(photo.id)} alt={title} fill className="object-contain" loading="eager" />
        {photos.length > 1 && (
          <>
            <link rel="preload" as="image" href={photoUrl(photos[next].id)} />
            <button onClick={() => onIndexChange(prev)} aria-label="Previous photo" className={`${ARROW_CLASS} left-4`}>
              &larr;
            </button>
            <button onClick={() => onIndexChange(next)} aria-label="Next photo" className={`${ARROW_CLASS} right-4`}>
              &rarr;
            </button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="flex gap-1 overflow-x-auto p-2">
          {photos.map((thumb, i) => (
            <button
              key={thumb.id}
              ref={i === index ? activeThumb : undefined}
              onClick={() => onIndexChange(i)}
              aria-label={`Photo ${i + 1}`}
              className={`relative h-12 w-12 flex-none sm:h-16 sm:w-16 ${i === index ? "border-2 border-orange-500" : "opacity-50 hover:opacity-100"}`}
            >
              <Image src={photoUrl(thumb.id, true)} alt="" fill className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </ViewerShell>
  );
}

interface VideoViewerProps {
  video: ApiVideo;
  onClose: () => void;
}

/** fullscreen video. logged-in browsers get the full version when there's a public cut. */
export function VideoViewer({ video, onClose }: VideoViewerProps) {
  const loginToken = useAnyLoginToken(LOGIN_TOKEN_KEYS);
  const streamUrl = videoStreamUrl(video.id);
  const src = video.has_public_cut && loginToken ? `${streamUrl}?token=${loginToken}` : streamUrl;

  return (
    <ViewerShell title={video.title} onClose={onClose}>
      <video
        className="min-h-0 w-full flex-1 object-contain"
        src={src}
        poster={videoThumbnailUrl(video.id)}
        controls
        playsInline
        preload="metadata"
      />
      {video.description && <p className="whitespace-pre-line p-4 text-center text-slate-300">{video.description}</p>}
    </ViewerShell>
  );
}
