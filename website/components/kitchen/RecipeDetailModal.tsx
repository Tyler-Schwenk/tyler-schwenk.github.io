"use client";

import { useState } from "react";
import Image from "next/image";
import PhotoLightbox from "@/components/PhotoLightbox";
import KitchenModal from "./KitchenModal";
import KitchenButton from "./KitchenButton";
import { KitchenFileInput, KitchenInput, KitchenLabel, KitchenTextarea } from "./KitchenFormControls";
import TagChip from "./TagChip";
import TagPicker from "./TagPicker";
import {
  addRecipePhotos,
  deleteRecipe,
  removeRecipePhoto,
  setRecipeCoverPhoto,
  updateRecipe,
} from "@/app/kitchen/recipesApi";
import { ApiError, HTTP_UNAUTHORIZED } from "@/lib/http";
import { Recipe, TagWithCount, recipePhotoUrl } from "./types";

// keep in sync with MAX_PHOTOS_PER_RECIPE in pi/services/website-backend/app/schemas.py
const MAX_PHOTOS = 12;

interface RecipeDetailModalProps {
  recipe: Recipe;
  isAdmin: boolean;
  token: string | null;
  availableTags: TagWithCount[];
  onClose: () => void;
  onUpdated: (recipe: Recipe) => void;
  onDeleted: (recipeId: number) => void;
  onAuthExpired: () => void;
}

/**
 * Expanded view of a single recipe: all its photos, name, description,
 * link, and tags. Clicking a photo (outside edit mode) opens it fullscreen.
 * When logged in as admin, offers inline editing (including
 * adding/removing photos and choosing the cover photo) and deletion.
 *
 * @param {RecipeDetailModalProps} props - Component props.
 * @returns {JSX.Element} The recipe detail modal.
 */
export default function RecipeDetailModal({
  recipe,
  isAdmin,
  token,
  availableTags,
  onClose,
  onUpdated,
  onDeleted,
  onAuthExpired,
}: RecipeDetailModalProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(recipe.name ?? "");
  const [description, setDescription] = useState(recipe.description ?? "");
  const [link, setLink] = useState(recipe.link ?? "");
  const [tags, setTags] = useState(recipe.tags.map((t) => t.name));
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  /**
   * Shows why an admin request failed. When the backend rejected our admin
   * token it also drops out of edit mode, logs out, and tells the user to
   * log in again.
   *
   * @param {unknown} err - What the recipes api threw.
   */
  function showFailure(err: unknown) {
    if (err instanceof ApiError && err.status === HTTP_UNAUTHORIZED) {
      setEditing(false);
      setError("your admin login expired - log in again with the Admin button, then retry");
      onAuthExpired();
      return;
    }
    setError(err instanceof Error ? err.message : "something went wrong - try again");
  }

  /** Saves the edited name/description/link/tags via the admin-only PATCH endpoint. */
  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const updated = await updateRecipe(recipe.id, token, {
        name: name.trim() || null,
        description: description.trim() || null,
        link: link.trim() || null,
        tags,
      });
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      showFailure(err);
    } finally {
      setSaving(false);
    }
  }

  /** Deletes the recipe after a confirmation prompt. */
  async function handleDelete() {
    if (!window.confirm(`Delete "${recipe.name || "this recipe"}"? This can't be undone.`)) return;
    setError(null);
    try {
      await deleteRecipe(recipe.id, token);
      onDeleted(recipe.id);
      onClose();
    } catch (err) {
      showFailure(err);
    }
  }

  /**
   * Uploads newly picked files straight to the recipe's photo list.
   *
   * @param {FileList | null} files - Files chosen from the file input.
   */
  async function handleAddPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (recipe.photos.length + files.length > MAX_PHOTOS) {
      setError(`too many photos -- a recipe can have at most ${MAX_PHOTOS}`);
      return;
    }
    setError(null);
    setPhotoBusy(true);
    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append("files", file));
    try {
      onUpdated(await addRecipePhotos(recipe.id, token, formData));
    } catch (err) {
      showFailure(err);
    } finally {
      setPhotoBusy(false);
    }
  }

  /**
   * Promotes a photo to be the recipe's cover image.
   *
   * @param {number} photoId - Photo to promote.
   */
  async function handleSetThumbnail(photoId: number) {
    setError(null);
    setPhotoBusy(true);
    try {
      onUpdated(await setRecipeCoverPhoto(recipe.id, photoId, token));
    } catch (err) {
      showFailure(err);
    } finally {
      setPhotoBusy(false);
    }
  }

  /**
   * Removes a single photo from the recipe.
   *
   * @param {number} photoId - Photo to remove.
   */
  async function handleRemovePhoto(photoId: number) {
    setError(null);
    setPhotoBusy(true);
    try {
      await removeRecipePhoto(recipe.id, photoId, token);
      onUpdated({ ...recipe, photos: recipe.photos.filter((p) => p.id !== photoId) });
    } catch (err) {
      showFailure(err);
    } finally {
      setPhotoBusy(false);
    }
  }

  const footer = isAdmin ? (
    editing ? (
      <>
        <KitchenButton variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
          Cancel
        </KitchenButton>
        <KitchenButton variant="primary" onClick={handleSave} disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </KitchenButton>
      </>
    ) : (
      <>
        <KitchenButton variant="danger" onClick={handleDelete}>
          Delete
        </KitchenButton>
        <KitchenButton variant="primary" onClick={() => setEditing(true)}>
          Edit
        </KitchenButton>
      </>
    )
  ) : undefined;

  return (
    <KitchenModal title={recipe.name || "Untitled recipe"} onClose={onClose} footer={footer} wide>
      <div className="space-y-4">
        {error && (
          <p className="text-[13px] text-[var(--k-fg-danger-strong)] bg-[var(--k-danger-soft)] border border-[var(--k-border-danger-subtle)] rounded-[3px] px-3 py-2">
            {error}
          </p>
        )}

        {!editing && recipe.photos.length > 0 && (
          <div className="space-y-2">
            <PhotoButton
              src={recipePhotoUrl(recipe.photos[0].id)}
              alt={recipe.name ?? "recipe photo"}
              sizes="(max-width: 672px) 100vw, 640px"
              className="aspect-[4/3]"
              onClick={() => setLightboxIndex(0)}
            />
            {recipe.photos.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {recipe.photos.slice(1).map((photo, i) => (
                  <PhotoButton
                    key={photo.id}
                    src={recipePhotoUrl(photo.id, true)}
                    alt={recipe.name ?? "recipe photo"}
                    sizes="120px"
                    className="aspect-square"
                    onClick={() => setLightboxIndex(i + 1)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {editing && recipe.photos.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {recipe.photos.map((photo, i) => (
              <div
                key={photo.id}
                className="relative aspect-square rounded-[3px] overflow-hidden border border-[var(--k-border-default)]"
              >
                <Image
                  src={recipePhotoUrl(photo.id, true)}
                  alt={recipe.name ?? "recipe photo"}
                  fill
                  sizes="160px"
                  className="object-cover"
                />
                <div className="absolute inset-0 flex flex-col justify-between p-1">
                  <button
                    type="button"
                    aria-label="remove photo"
                    onClick={() => handleRemovePhoto(photo.id)}
                    disabled={photoBusy}
                    className="self-end w-6 h-6 rounded-[2px] bg-[var(--k-dark)] text-[var(--k-white)] text-sm leading-6 disabled:opacity-50"
                  >
                    &times;
                  </button>
                  {i === 0 ? (
                    <span className="self-start text-[10px] px-1 py-0.5 rounded-[2px] bg-[var(--k-brand-softer)] text-[var(--k-fg-brand-strong)] font-medium">
                      Cover
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSetThumbnail(photo.id)}
                      disabled={photoBusy}
                      className="self-start text-[10px] px-1 py-0.5 rounded-[2px] bg-[var(--k-neutral-primary-soft)] text-[var(--k-heading)] hover:bg-[var(--k-neutral-secondary-medium)] disabled:opacity-50"
                    >
                      Make cover
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {editing && (
          <KitchenFileInput
            id="edit-recipe-photos"
            label={photoBusy ? "Uploading..." : "Add photos"}
            accept="image/*"
            multiple
            disabled={photoBusy}
            onChange={(e) => {
              handleAddPhotos(e.target.files);
              e.target.value = "";
            }}
          />
        )}

        {editing ? (
          <>
            <div>
              <KitchenLabel htmlFor="edit-recipe-name">Name</KitchenLabel>
              <KitchenInput id="edit-recipe-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </div>
            <div>
              <KitchenLabel htmlFor="edit-recipe-description">Description</KitchenLabel>
              <KitchenTextarea
                id="edit-recipe-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={6}
              />
            </div>
            <div>
              <KitchenLabel htmlFor="edit-recipe-link">Link</KitchenLabel>
              <KitchenInput
                id="edit-recipe-link"
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="link to the original recipe, if there is one"
                maxLength={500}
              />
            </div>
            <TagPicker availableTags={availableTags} selected={tags} onChange={setTags} />
          </>
        ) : (
          <>
            {recipe.description && (
              <p className="text-[15px] text-[var(--k-body)] font-[family-name:var(--k-font-sans)] leading-relaxed whitespace-pre-wrap">
                {recipe.description}
              </p>
            )}
            {recipe.link && (
              <a
                href={recipe.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-[15px] font-medium text-[var(--k-fg-brand)] underline underline-offset-2 hover:no-underline font-[family-name:var(--k-font-sans)]"
              >
                View original recipe
              </a>
            )}
            {recipe.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-4 border-t border-[var(--k-border-default-subtle)]">
                {recipe.tags.map((tag) => (
                  <TagChip key={tag.id} label={tag.name} />
                ))}
              </div>
            )}
            {!recipe.description && !recipe.link && recipe.photos.length === 0 && (
              <p className="text-[13px] text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)]">
                Just a name so far.
              </p>
            )}
          </>
        )}
      </div>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={recipe.photos.map((photo) => ({
            src: recipePhotoUrl(photo.id),
            alt: recipe.name ?? "recipe photo",
          }))}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </KitchenModal>
  );
}

/** a photo tile that opens the fullscreen viewer. className sets its aspect ratio. */
function PhotoButton({
  src,
  alt,
  sizes,
  className,
  onClick,
}: {
  src: string;
  alt: string;
  sizes: string;
  className: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label="view photo fullscreen"
      onClick={onClick}
      className={`relative block w-full rounded-[3px] overflow-hidden border border-[var(--k-border-default)] bg-[var(--k-neutral-secondary-soft)] cursor-zoom-in hover:border-[var(--k-border-default-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)] ${className}`}
    >
      <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
    </button>
  );
}
