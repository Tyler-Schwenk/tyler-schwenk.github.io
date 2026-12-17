"use client";

import Image from "next/image";
import { Recipe, recipePhotoUrl } from "./types";

/**
 * A clickable recipe grid tile: cover photo (or placeholder), name, and
 * its tags. Opens the recipe detail modal when clicked.
 *
 * @param {object} props - Component props.
 * @param {Recipe} props.recipe - The recipe to summarize.
 * @param {() => void} props.onClick - Called when the card is activated.
 * @returns {JSX.Element} The recipe card.
 */
export default function RecipeCard({ recipe, onClick }: { recipe: Recipe; onClick: () => void }) {
  const cover = recipe.photos[0];

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col text-left rounded-[3px] border border-[var(--k-border-default)] bg-[var(--k-neutral-primary-soft)] overflow-hidden hover:border-[var(--k-border-default-strong)] hover:bg-[var(--k-neutral-secondary-medium)] active:shadow-[inset_0_2px_4px_var(--k-inset-press)] transition-colors duration-[120ms] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)]"
    >
      <div className="w-full aspect-square bg-[var(--k-neutral-secondary-soft)] relative">
        {cover ? (
          <Image
            src={recipePhotoUrl(cover.id, true)}
            alt={recipe.name ?? "recipe photo"}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[var(--k-border-default-subtle)] text-5xl font-[family-name:var(--k-font-serif)]">
            {recipe.name?.trim().charAt(0).toUpperCase() || "?"}
          </div>
        )}
        {recipe.photos.length > 1 && (
          <span className="absolute bottom-1.5 right-1.5 px-1 rounded-[2px] bg-[var(--k-dark)] text-[var(--k-white)] text-[11px] leading-[18px] font-[family-name:var(--k-font-mono)]">
            {recipe.photos.length}
            <span className="sr-only"> photos</span>
          </span>
        )}
      </div>
      <div className="w-full min-w-0 p-3 border-t border-[var(--k-border-default)]">
        <h3 className="text-[15px] leading-snug font-medium text-[var(--k-heading)] font-[family-name:var(--k-font-serif)] line-clamp-2">
          {recipe.name || "Untitled recipe"}
        </h3>
        {recipe.tags.length > 0 && (
          <p className="mt-1 text-xs text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)] truncate">
            {recipe.tags.map((tag) => tag.name).join(", ")}
          </p>
        )}
      </div>
    </button>
  );
}
