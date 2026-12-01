"use client";

import { useState, type DragEvent } from "react";
import SetArt from "./SetArt";
import { SpinnerIcon } from "./playerIcons";

// only images, like the picker's accept
const IMAGE_TYPE_PREFIX = "image/";

/**
 * an image you click to replace: a cover or a photo shown as is, with "Change" (or "Add")
 * over it on hover and keyboard focus, and always along its bottom on touchscreens. tapping
 * it opens the file picker, and on a laptop an image can be dropped on it. phone photos and
 * HEIC are fine, the backend converts them. a spinner sits over it while it uploads.
 *
 * @param {object} props
 * @param {string | null} props.src - the image now, null for none (the placeholder tile).
 * @param {string} props.label - what it is, for screen readers, like "set cover".
 * @param {(file: File) => void} props.onFile - called with the picked or dropped image.
 * @param {boolean} [props.busy] - uploading: shows the spinner and ignores taps and drops.
 * @param {boolean} [props.round] - a circle, for a dj's photo.
 * @param {string} [props.className] - its size, like "h-20 w-20".
 * @returns {JSX.Element} the tile.
 */
export default function CoverPicker({
  src,
  label,
  onFile,
  busy = false,
  round = false,
  className = "h-20 w-20",
}: {
  src: string | null;
  label: string;
  onFile: (file: File) => void;
  busy?: boolean;
  round?: boolean;
  className?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const shape = round ? "rounded-full" : "";
  const action = src ? "Change" : "Add";

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = [...event.dataTransfer.files].find((dropped) => dropped.type.startsWith(IMAGE_TYPE_PREFIX));
    if (file && !busy) onFile(file);
  };

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`group relative block shrink-0 cursor-pointer overflow-hidden focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-den-accent ${shape} ${className} ${
        dragging ? "outline outline-2 outline-offset-2 outline-den-accent" : ""
      } ${busy ? "pointer-events-none" : ""}`}
    >
      <SetArt src={src} className={`h-full w-full ${shape}`} />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 bg-den-ink/75 py-1 text-center font-den-mono text-[10px] uppercase text-den-bg opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100"
      >
        {action}
      </span>
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center bg-den-bg/70 text-den-ink">
          <SpinnerIcon />
        </span>
      )}
      <input
        type="file"
        accept={`${IMAGE_TYPE_PREFIX}*`}
        className="sr-only"
        aria-label={`${action} ${label}`}
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          // cleared so picking the same file again still fires a change
          event.target.value = "";
        }}
      />
    </label>
  );
}
