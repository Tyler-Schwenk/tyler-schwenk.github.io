"use client";

import { useCallback, useEffect, useState } from "react";
import KitchenWindow from "./KitchenWindow";
import KitchenButton from "./KitchenButton";
import { KitchenInput } from "./KitchenFormControls";
import TagChip from "./TagChip";
import RecipeCard from "./RecipeCard";
import AddRecipeModal from "./AddRecipeModal";
import RecipeDetailModal from "./RecipeDetailModal";
import AdminLoginModal from "./AdminLoginModal";
import { fetchRandomRecipe, fetchRecipes, fetchRecipeTags } from "@/app/kitchen/recipesApi";
import { useAdminAuth } from "@/lib/useAdminAuth";
import { ADMIN_TOKEN_STORAGE_KEY, Recipe, TagWithCount } from "./types";

// wait this long after the last keystroke before re-querying the backend
const SEARCH_DEBOUNCE_MS = 300;

/**
 * The Kitchen's recipe box: search, tag filters, a random-pick button, a
 * grid of recipes, and the entry points for adding a recipe or logging in
 * as admin to edit/delete. Owns all recipe/tag data fetching.
 *
 * @returns {JSX.Element} The recipe browser section.
 */
export default function RecipeBrowser() {
  const { token, isAdmin, login, logout } = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [allTags, setAllTags] = useState<TagWithCount[]>([]);
  const [search, setSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [randomizing, setRandomizing] = useState(false);

  /** Reloads the tag list (with fresh recipe counts) from the backend. */
  const refreshTags = useCallback(async () => {
    try {
      setAllTags(await fetchRecipeTags());
    } catch {
      // non-critical -- the tag picker just won't show suggestions
    }
  }, []);

  useEffect(() => {
    refreshTags();
  }, [refreshTags]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      fetchRecipes({ search, tags: selectedTags })
        .then((data) => {
          if (!cancelled) setErrorMsg(null);
          if (!cancelled) setRecipes(data);
        })
        .catch(() => {
          if (!cancelled) setErrorMsg("couldn't load recipes - check your connection and try again");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, selectedTags]);

  const filtering = search.trim() !== "" || selectedTags.length > 0;
  const firstLoad = loading && recipes.length === 0;

  function clearFilters() {
    setSearch("");
    setSelectedTags([]);
  }

  /** Toggles a tag filter chip on/off. */
  function toggleTag(name: string) {
    setSelectedTags((prev) => (prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]));
  }

  /** Picks a random recipe (within the current filters) and opens its detail view. */
  async function handleRandom() {
    setRandomizing(true);
    setErrorMsg(null);
    try {
      const recipe = await fetchRandomRecipe({ search, tags: selectedTags });
      if (!recipe) {
        setErrorMsg("no recipes match those filters yet");
        return;
      }
      setSelectedRecipe(recipe);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "couldn't pick a random recipe - try again");
    } finally {
      setRandomizing(false);
    }
  }

  return (
    <>
      <KitchenWindow
        title="Recipe Box"
        floating
        statusBar={
          <>
            <span aria-live="polite">
              {firstLoad
                ? "loading..."
                : `${recipes.length} ${recipes.length === 1 ? "recipe" : "recipes"}${filtering ? " found" : ""}`}
            </span>
            {filtering && (
              <button
                type="button"
                onClick={clearFilters}
                className="underline underline-offset-2 hover:text-[var(--k-heading)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)]"
              >
                clear filters
              </button>
            )}
          </>
        }
        actions={
          isAdmin ? (
            <KitchenButton size="sm" variant="ghost" onClick={logout}>
              Log Out
            </KitchenButton>
          ) : (
            <KitchenButton size="sm" variant="ghost" onClick={() => setShowLoginModal(true)}>
              Admin
            </KitchenButton>
          )
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div className="flex-1">
            <KitchenInput
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="search recipes..."
              aria-label="search recipes"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <KitchenButton variant="tertiary" onClick={handleRandom} disabled={randomizing}>
              {randomizing ? "Picking..." : "Random Recipe"}
            </KitchenButton>
            <KitchenButton variant="primary" onClick={() => setShowAddModal(true)}>
              Add a Recipe
            </KitchenButton>
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {allTags.map((tag) => (
              <TagChip
                key={tag.id}
                label={tag.name}
                count={tag.recipe_count}
                active={selectedTags.includes(tag.name)}
                onClick={() => toggleTag(tag.name)}
              />
            ))}
          </div>
        )}

        {errorMsg && (
          <p className="text-[13px] text-[var(--k-fg-danger-strong)] bg-[var(--k-danger-soft)] border border-[var(--k-border-danger-subtle)] rounded-[3px] px-3 py-2 mb-4">
            {errorMsg}
          </p>
        )}

        {firstLoad ? (
          <p className="py-8 text-center text-[13px] text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)]">
            Loading recipes...
          </p>
        ) : recipes.length > 0 ? (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 transition-opacity duration-[120ms] ${loading ? "opacity-60" : ""}`}
          >
            {recipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} onClick={() => setSelectedRecipe(recipe)} />
            ))}
          </div>
        ) : errorMsg ? null : filtering ? (
          <p className="py-8 text-center text-[13px] text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)]">
            Nothing matches that.{" "}
            <button type="button" onClick={clearFilters} className="underline underline-offset-2 text-[var(--k-fg-brand)] hover:no-underline">
              Clear filters
            </button>
          </p>
        ) : (
          <p className="py-8 text-center text-[13px] text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)]">
            No recipes yet.{" "}
            <button type="button" onClick={() => setShowAddModal(true)} className="underline underline-offset-2 text-[var(--k-fg-brand)] hover:no-underline">
              Add the first one
            </button>
          </p>
        )}
      </KitchenWindow>

      {showAddModal && (
        <AddRecipeModal
          availableTags={allTags}
          onClose={() => setShowAddModal(false)}
          onCreated={(recipe) => {
            setRecipes((prev) => [recipe, ...prev]);
            refreshTags();
            setShowAddModal(false);
          }}
        />
      )}

      {selectedRecipe && (
        <RecipeDetailModal
          recipe={selectedRecipe}
          isAdmin={isAdmin}
          token={token}
          availableTags={allTags}
          onClose={() => setSelectedRecipe(null)}
          onUpdated={(updated) => {
            setRecipes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
            setSelectedRecipe(updated);
            refreshTags();
          }}
          onDeleted={(recipeId) => {
            setRecipes((prev) => prev.filter((r) => r.id !== recipeId));
            setSelectedRecipe(null);
            refreshTags();
          }}
          onAuthExpired={logout}
        />
      )}

      {showLoginModal && <AdminLoginModal onClose={() => setShowLoginModal(false)} onLogin={login} />}
    </>
  );
}
