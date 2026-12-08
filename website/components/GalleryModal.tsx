"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/admin/adminApi";
import { KILN_TOKEN_KEY } from "@/app/kiln/kilnJournalApi";
import { ADMIN_TOKEN_STORAGE_KEY as KITCHEN_TOKEN_STORAGE_KEY } from "@/components/kitchen/types";
import { GUEST_TOKEN_STORAGE_KEY } from "@/components/opium-den/GuestBooth";
import { useAnyLoginToken } from "@/lib/useAdminAuth";

const LOGIN_TOKEN_KEYS = [ADMIN_TOKEN_STORAGE_KEY, KITCHEN_TOKEN_STORAGE_KEY, KILN_TOKEN_KEY, GUEST_TOKEN_STORAGE_KEY];

interface MediaItem {
  src: string;
  /** small version for the thumbnail strip -- falls back to src when there isn't one */
  thumbSrc?: string;
  alt: string;
  type: "image" | "video";
  /** the backend has a cut of this video for logged-out viewers; send a login token to get the full one */
  fullForLogins?: boolean;
}

interface Gallery {
  title: string;
  description: string;
  coverImage: string;
  media: MediaItem[];
  externalUrl?: string;
  externalLinkText?: string;
}

interface GalleryModalProps {
  galleries: Record<string, Gallery>;
}

export default function GalleryModal({ galleries }: GalleryModalProps) {
  const [selectedGallery, setSelectedGallery] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const loginToken = useAnyLoginToken(LOGIN_TOKEN_KEYS);

  const mediaSrc = (item: MediaItem) =>
    item.fullForLogins && loginToken ? `${item.src}?token=${loginToken}` : item.src;

  const openGallery = (galleryKey: string) => {
    setSelectedGallery(galleryKey);
    setCurrentIndex(0);
  };

  const closeGallery = () => {
    setSelectedGallery(null);
  };

  const goToNext = () => {
    if (selectedGallery) {
      const gallery = galleries[selectedGallery];
      setCurrentIndex((prev) => (prev + 1) % gallery.media.length);
    }
  };

  const goToPrev = () => {
    if (selectedGallery) {
      const gallery = galleries[selectedGallery];
      setCurrentIndex((prev) => (prev - 1 + gallery.media.length) % gallery.media.length);
    }
  };

  const currentGallery = selectedGallery ? galleries[selectedGallery] : null;

  useEffect(() => {
    if (!currentGallery) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeGallery();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentGallery]);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {Object.entries(galleries).map(([key, gallery]) => (
          <button
            key={key}
            onClick={() => openGallery(key)}
            className="group relative overflow-hidden rounded-lg bg-slate-800 hover:bg-slate-700 transition-all duration-300 hover:scale-105 hover:shadow-2xl text-left"
          >
            <div className="aspect-video relative overflow-hidden">
              <Image
                src={gallery.coverImage}
                alt={gallery.title}
                fill
                className="object-cover group-hover:scale-110 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/50 to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />
            </div>
            <div className="p-6">
              <h3 className="text-2xl font-bold text-white mb-2 group-hover:text-orange-500 transition-colors">
                {gallery.title}
              </h3>
              <p className="text-slate-400 mb-2 whitespace-pre-line">{gallery.description}</p>
              <p className="text-orange-500 text-sm">
                {gallery.media.length === 0
                  ? null
                  : gallery.media.every((item) => item.type === "video")
                  ? gallery.media.length === 1
                    ? "video"
                    : `${gallery.media.length} videos`
                  : `${gallery.media.length} photos`}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Full Screen Modal */}
      {currentGallery && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center">
          {/* Close button */}
          <button
            onClick={closeGallery}
            className="absolute top-16 right-6 h-12 w-12 rounded-full border border-white/40 bg-black/60 text-white hover:text-orange-500 hover:border-orange-500 transition-colors text-3xl font-light z-50"
            aria-label="Close gallery"
          >
            ×
          </button>

          {/* External link overlay — shown for any gallery with an externalUrl */}
          {currentGallery.externalUrl ? (
            <div
              className="flex flex-col items-center justify-center gap-8"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 className="text-4xl font-bold text-white">
                {currentGallery.externalLinkText || "View Gallery"}
              </h2>
              <a
                href={currentGallery.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-4 bg-orange-500 hover:bg-orange-600 text-white text-xl font-semibold rounded-lg transition-colors"
              >
                View Gallery →
              </a>
            </div>
          ) : currentGallery.media.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 text-white/60">
              <p className="text-xl">No photos yet.</p>
            </div>
          ) : (
            <>
              {/* Main image */}
              <div
                className="relative w-full h-full flex flex-col items-center justify-center p-4 pb-32"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="relative w-full h-full max-w-7xl">
                  {currentGallery.media[currentIndex].type === "image" ? (
                    <Image
                      src={currentGallery.media[currentIndex].src}
                      alt={currentGallery.media[currentIndex].alt}
                      fill
                      className="object-contain"
                      priority
                      sizes="(max-width: 1536px) 100vw, 1536px"
                    />
                  ) : (
                    <video
                      className="w-full h-full object-contain"
                      src={mediaSrc(currentGallery.media[currentIndex])}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  )}
                </div>

                {/* Preload next/prev images */}
                {currentGallery.media.length > 1 && (
                  <>
                    {currentIndex > 0 &&
                      currentGallery.media[currentIndex - 1].type === "image" && (
                        <link
                          rel="preload"
                          as="image"
                          href={currentGallery.media[currentIndex - 1].src}
                        />
                      )}
                    {currentIndex < currentGallery.media.length - 1 &&
                      currentGallery.media[currentIndex + 1].type === "image" && (
                        <link
                          rel="preload"
                          as="image"
                          href={currentGallery.media[currentIndex + 1].src}
                        />
                      )}
                  </>
                )}

                {/* Navigation arrows */}
                {currentGallery.media.length > 1 && (
                  <>
                    <button
                      onClick={goToPrev}
                      className="absolute left-6 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all text-3xl"
                      aria-label="Previous image"
                    >
                      ←
                    </button>
                    <button
                      onClick={goToNext}
                      className="absolute right-6 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all text-3xl"
                      aria-label="Next image"
                    >
                      →
                    </button>
                  </>
                )}

                {/* Counter */}
                <div className="absolute top-6 left-6 text-white/75 text-sm">
                  {currentIndex + 1} / {currentGallery.media.length}
                </div>
              </div>

              {/* Thumbnail strip */}
              <div
                className="absolute bottom-0 left-0 right-0 bg-black/50 backdrop-blur-sm p-4 overflow-x-auto"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex gap-3 justify-center min-w-max mx-auto">
                  {currentGallery.media.map((item, index) => {
                    // Only load thumbnails that are near the current index for performance
                    const shouldLoad = Math.abs(index - currentIndex) <= 5;
                    
                    return (
                      <button
                        key={index}
                        onClick={() => setCurrentIndex(index)}
                        className={`relative flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden transition-all ${
                          index === currentIndex
                            ? "ring-4 ring-orange-500 scale-110"
                            : "ring-2 ring-white/20 hover:ring-white/40 opacity-60 hover:opacity-100"
                        }`}
                      >
                        {shouldLoad ? (
                          item.type === "image" ? (
                            <Image
                              src={item.thumbSrc ?? item.src}
                              alt={item.alt}
                              fill
                              className="object-cover"
                              loading={index === currentIndex ? "eager" : "lazy"}
                              sizes="80px"
                            />
                          ) : (
                            <video
                              className="w-full h-full object-cover"
                              src={mediaSrc(item)}
                              muted
                              playsInline
                              preload="metadata"
                            />
                          )
                        ) : (
                          <div className="w-full h-full bg-slate-700" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
