"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { ApiPhoto, ApiVideo } from "@/app/gallery/galleryApi";
import { photoUrl, videoThumbnailUrl } from "@/lib/api";
import { PhotoViewer, VideoViewer } from "./GalleryViewer";
import { ChromeTitle, MarqueeHeading } from "./GalleryTitles";
import JustifiedGrid from "./JustifiedGrid";
import styles from "./gallery.module.css";
import { useViewerState } from "./useViewerState";
import type { Album, WallItem } from "./wallItems";

const COVER_ROW_HEIGHT_PX = 300;
const MOBILE_COVER_ROW_HEIGHT_PX = 170;
const PHOTO_ROW_HEIGHT_PX = 240;
const MOBILE_PHOTO_ROW_HEIGHT_PX = 130;
// for older uploads with no size stored
const FALLBACK_ASPECT = 4 / 3;

interface GalleryWallProps {
  trips: WallItem[];
  people: WallItem[];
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
    <button onClick={onClick} className="group absolute inset-0 cursor-pointer text-left focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-cyan-400">
      {src && <Image src={src} alt={alt} fill className="object-cover transition duration-300 group-hover:scale-105 group-hover:brightness-110" />}
      {children}
    </button>
  );
}

function TileLabel({ title, detail }: { title: string; detail?: string }) {
  return (
    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-4 sm:from-black/80 sm:px-3 sm:pb-2 sm:pt-8">
      <span className="block text-base leading-none text-white sm:text-2xl sm:leading-none">{title}</span>
      {detail && <span className="hidden text-lg leading-none text-slate-200 sm:block">{detail}</span>}
    </span>
  );
}

function PlayIcon() {
  return (
    <span className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 sm:h-10 sm:w-10">
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white sm:h-5 sm:w-5" aria-hidden="true">
        <path d="M8 5v14l11-7z" />
      </svg>
    </span>
  );
}

interface WallTileProps {
  item: WallItem;
  /** an album's picked photo, null until it's picked */
  cover: ApiPhoto | null;
  onOpenAlbum: (slug: string) => void;
  onOpenVideo: (video: ApiVideo) => void;
}

function WallTile({ item, cover, onOpenAlbum, onOpenVideo }: WallTileProps) {
  if (item.kind === "video") {
    const { video } = item;
    return (
      <Tile src={videoThumbnailUrl(video.id)} alt="Video:" onClick={() => onOpenVideo(video)}>
        <PlayIcon />
        <TileLabel title={video.title} detail={video.duration ? formatDuration(video.duration) : undefined} />
      </Tile>
    );
  }
  const { album } = item;
  return (
    <Tile src={cover ? photoUrl(cover.id, true) : undefined} alt="" onClick={() => onOpenAlbum(album.slug)}>
      <TileLabel title={album.title} detail={`${album.photos.length} ${album.photos.length === 1 ? "photo" : "photos"}`} />
    </Tile>
  );
}

interface WallSectionProps {
  heading: string;
  items: WallItem[];
  onOpenAlbum: (slug: string) => void;
  onOpenVideo: (video: ApiVideo) => void;
}

function WallSection({ heading, items, onOpenAlbum, onOpenVideo }: WallSectionProps) {
  const [covers, setCovers] = useState<Record<string, ApiPhoto>>({});

  useEffect(() => {
    const albums = items.flatMap((item) => (item.kind === "album" ? [item.album] : []));
    // picked after mount, since a random pick during render wouldn't match the static html
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCovers(
      Object.fromEntries(albums.map(({ slug, photos }) => [slug, photos[Math.floor(Math.random() * photos.length)]]))
    );
  }, [items]);

  if (items.length === 0) return null;

  const coverOf = (item: WallItem) => (item.kind === "album" ? (covers[item.album.slug] ?? null) : null);

  return (
    <section className="mb-8">
      <MarqueeHeading text={heading} />
      <JustifiedGrid
        aspects={items.map((item) => aspectOf(item.kind === "video" ? item.video : (coverOf(item) ?? item.album.photos[0])))}
        rowHeightPx={COVER_ROW_HEIGHT_PX}
        mobileRowHeightPx={MOBILE_COVER_ROW_HEIGHT_PX}
        renderTile={(i) => (
          <WallTile item={items[i]} cover={coverOf(items[i])} onOpenAlbum={onOpenAlbum} onOpenVideo={onOpenVideo} />
        )}
      />
    </section>
  );
}

function AlbumView({ album, onBack }: { album: Album; onBack: () => void }) {
  const viewer = useViewerState<number>();

  return (
    <div>
      {/* sits beside the fixed nav button */}
      <button
        onClick={onBack}
        aria-label="Back to gallery"
        className={`${styles.back} fixed left-20 top-[1.125rem] z-10 flex h-11 items-center gap-2 px-2 text-2xl hover:text-cyan-300 sm:left-[5.5rem] sm:top-[1.375rem] sm:text-3xl`}
      >
        <svg viewBox="0 0 10 12" className="h-[0.6em] fill-current" aria-hidden="true">
          <path d="M10 0v12L0 6z" />
        </svg>
        <span>BACK</span>
      </button>
      <div className="px-4 pt-20 sm:px-48 sm:pt-8">
        <ChromeTitle text={album.title} />
      </div>
      <div className="mx-auto max-w-3xl px-4 pb-6 pt-4 text-center text-xl leading-tight sm:text-2xl">
        <p className="whitespace-pre-line">{album.description}</p>
        {album.externalLink && (
          <a href={album.externalLink.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-cyan-300 underline underline-offset-4 hover:text-white">
            {album.externalLink.text}
          </a>
        )}
      </div>
      <JustifiedGrid
        aspects={album.photos.map(aspectOf)}
        rowHeightPx={PHOTO_ROW_HEIGHT_PX}
        mobileRowHeightPx={MOBILE_PHOTO_ROW_HEIGHT_PX}
        renderTile={(i) => (
          <Tile src={photoUrl(album.photos[i].id, true)} alt={`${album.title}, photo ${i + 1}`} onClick={() => viewer.open(i)} />
        )}
      />
      {viewer.item !== null && (
        <PhotoViewer title={album.title} photos={album.photos} index={viewer.item} onIndexChange={viewer.setItem} onClose={viewer.close} />
      )}
    </div>
  );
}

/**
 * the gallery: one random photo per album plus the videos, grouped by category. opening an album
 * puts its slug in the url hash, so the back button closes it and it can be linked to.
 *
 * @param props.children - intro shown above the wall, hidden while an album is open.
 */
export default function GalleryWall({ trips, people, children }: GalleryWallProps) {
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const videoViewer = useViewerState<ApiVideo>();
  const wallScrollY = useRef(0);
  const openedFromWall = useRef(false);

  useEffect(() => {
    const readHash = () => setOpenSlug(window.location.hash.slice(1) || null);
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const openAlbum = [...trips, ...people]
    .flatMap((item) => (item.kind === "album" ? [item.album] : []))
    .find((album) => album.slug === openSlug);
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
        <WallSection heading="Trips" items={trips} onOpenAlbum={open} onOpenVideo={videoViewer.open} />
        <WallSection heading="People" items={people} onOpenAlbum={open} onOpenVideo={videoViewer.open} />
      </div>
      {openAlbum && <AlbumView key={openAlbum.slug} album={openAlbum} onBack={goBack} />}
      {videoViewer.item && <VideoViewer video={videoViewer.item} onClose={videoViewer.close} />}
    </>
  );
}
