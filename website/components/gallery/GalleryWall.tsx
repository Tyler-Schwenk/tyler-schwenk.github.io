"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiPhoto, ApiVideo } from "@/app/gallery/galleryApi";
import { photoUrl, videoThumbnailUrl } from "@/lib/api";
import { PhotoViewer, VideoViewer } from "./GalleryViewer";
import JustifiedGrid from "./JustifiedGrid";

const COVER_ROW_HEIGHT_PX = 300;
const MOBILE_COVER_ROW_HEIGHT_PX = 170;
const PHOTO_ROW_HEIGHT_PX = 240;
const MOBILE_PHOTO_ROW_HEIGHT_PX = 130;
// for older uploads with no size stored
const FALLBACK_ASPECT = 4 / 3;

export interface Album {
  slug: string;
  title: string;
  description: string;
  /** never empty */
  photos: ApiPhoto[];
  externalLink?: { url: string; text: string };
}

interface GalleryWallProps {
  trips: Album[];
  people: Album[];
  videos: ApiVideo[];
  children: React.ReactNode;
}

const aspectOf = ({ width, height }: { width: number | null; height: number | null }) =>
  width && height ? width / height : FALLBACK_ASPECT;

function formatDuration(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

interface TileProps {
  /** left out while the photo isn't picked yet */
  src?: string;
  alt: string;
  onClick: () => void;
  children?: React.ReactNode;
}

function Tile({ src, alt, onClick, children }: TileProps) {
  return (
    <button onClick={onClick} className="group absolute inset-0 cursor-pointer text-left focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-orange-500">
      {src && <Image src={src} alt={alt} fill className="object-cover transition duration-300 group-hover:scale-105 group-hover:brightness-110" />}
      {children}
    </button>
  );
}

function TileLabel({ title, detail }: { title: string; detail?: string }) {
  return (
    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-8 sm:px-3">
      <span className="block text-sm font-bold text-white sm:text-base">{title}</span>
      {detail && <span className="block text-xs text-slate-300">{detail}</span>}
    </span>
  );
}

function SectionHeading({ children }: { children: string }) {
  return <h2 className="mb-3 mt-10 px-3 text-2xl font-bold text-white sm:px-0">{children}</h2>;
}

interface AlbumSectionProps {
  heading: string;
  albums: Album[];
  onOpen: (slug: string) => void;
}

function AlbumSection({ heading, albums, onOpen }: AlbumSectionProps) {
  const [covers, setCovers] = useState<ApiPhoto[] | null>(null);

  useEffect(() => {
    // picked after mount, since a random pick during render wouldn't match the static html
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCovers(albums.map(({ photos }) => photos[Math.floor(Math.random() * photos.length)]));
  }, [albums]);

  if (albums.length === 0) return null;

  return (
    <section>
      <SectionHeading>{heading}</SectionHeading>
      <JustifiedGrid
        aspects={(covers ?? albums.map((album) => album.photos[0])).map(aspectOf)}
        rowHeightPx={COVER_ROW_HEIGHT_PX}
        mobileRowHeightPx={MOBILE_COVER_ROW_HEIGHT_PX}
        renderTile={(i) => (
          <Tile src={covers ? photoUrl(covers[i].id, true) : undefined} alt="" onClick={() => onOpen(albums[i].slug)}>
            <TileLabel
              title={albums[i].title}
              detail={`${albums[i].photos.length} ${albums[i].photos.length === 1 ? "photo" : "photos"}`}
            />
          </Tile>
        )}
      />
    </section>
  );
}

function VideoSection({ videos }: { videos: ApiVideo[] }) {
  const [openVideo, setOpenVideo] = useState<ApiVideo | null>(null);
  const close = useCallback(() => setOpenVideo(null), []);

  if (videos.length === 0) return null;

  return (
    <section>
      <SectionHeading>Videos</SectionHeading>
      <JustifiedGrid
        aspects={videos.map(aspectOf)}
        rowHeightPx={COVER_ROW_HEIGHT_PX}
        mobileRowHeightPx={MOBILE_COVER_ROW_HEIGHT_PX}
        renderTile={(i) => (
          <Tile src={videoThumbnailUrl(videos[i].id)} alt="" onClick={() => setOpenVideo(videos[i])}>
            <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60">
              <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
            <TileLabel title={videos[i].title} detail={videos[i].duration ? formatDuration(videos[i].duration) : undefined} />
          </Tile>
        )}
      />
      {openVideo && <VideoViewer video={openVideo} onClose={close} />}
    </section>
  );
}

function AlbumView({ album, onBack }: { album: Album; onBack: () => void }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const close = useCallback(() => setOpenIndex(null), []);

  return (
    <div>
      {/* left padding clears the fixed nav button */}
      <div className="sticky top-0 z-10 flex min-h-20 items-center gap-3 bg-slate-900/95 py-3 pl-20 pr-3 text-white sm:pl-24">
        <button onClick={onBack} aria-label="Back to gallery" className="h-11 w-11 flex-none text-2xl hover:text-orange-500">
          &larr;
        </button>
        <h1 className="min-w-0 flex-1 text-xl font-bold sm:text-2xl">{album.title}</h1>
      </div>
      <div className="px-3 pb-4 sm:px-0">
        <p className="max-w-3xl whitespace-pre-line text-slate-300">{album.description}</p>
        {album.externalLink && (
          <a href={album.externalLink.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-orange-400 underline hover:text-orange-300">
            {album.externalLink.text}
          </a>
        )}
      </div>
      <JustifiedGrid
        aspects={album.photos.map(aspectOf)}
        rowHeightPx={PHOTO_ROW_HEIGHT_PX}
        mobileRowHeightPx={MOBILE_PHOTO_ROW_HEIGHT_PX}
        renderTile={(i) => (
          <Tile src={photoUrl(album.photos[i].id, true)} alt={`${album.title}, photo ${i + 1}`} onClick={() => setOpenIndex(i)} />
        )}
      />
      {openIndex !== null && (
        <PhotoViewer title={album.title} photos={album.photos} index={openIndex} onIndexChange={setOpenIndex} onClose={close} />
      )}
    </div>
  );
}

/**
 * the gallery: one random photo per album, grouped by category. opening an album
 * puts its slug in the url hash, so the back button closes it and it can be linked to.
 *
 * @param props.children - intro shown above the wall, hidden while an album is open.
 */
export default function GalleryWall({ trips, people, videos, children }: GalleryWallProps) {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const wallScrollY = useRef(0);
  const openedFromWall = useRef(false);

  useEffect(() => {
    const readHash = () => setOpenSlug(window.location.hash.slice(1) || null);
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const openAlbum = [...trips, ...people].find((album) => album.slug === openSlug);
  const visibleSlug = openAlbum?.slug;

  useEffect(() => {
    window.scrollTo({ top: visibleSlug ? 0 : wallScrollY.current, behavior: "instant" });
  }, [visibleSlug]);

  const open = (slug: string) => {
    wallScrollY.current = window.scrollY;
    openedFromWall.current = true;
    window.location.hash = slug;
  };

  const goBack = () => {
    // someone who landed on an album link has no wall to go back to
    if (openedFromWall.current) window.history.back();
    else window.location.hash = "";
  };

  return (
    <>
      <div className={openAlbum ? "hidden" : undefined}>
        {children}
        <AlbumSection heading="Trips" albums={trips} onOpen={open} />
        <AlbumSection heading="People" albums={people} onOpen={open} />
        <VideoSection videos={videos} />
      </div>
      {openAlbum && <AlbumView key={openAlbum.slug} album={openAlbum} onBack={goBack} />}
    </>
  );
}
