import { API_BASE } from "@/lib/api";
import { fetchJson, HTTP_NOT_FOUND, readJson, sendRequest, submitRequest } from "@/lib/http";
import type { Recipe, TagWithCount } from "@/components/kitchen/types";

/**
 * client for the backend's /recipes endpoints (see pi/docs/api.md). reads throw
 * an ApiError the page words itself. the writes throw one whose message is
 * already fit to show in the modal; status 401 means the admin login expired.
 */

const RECIPES_URL = `${API_BASE}/recipes`;

const UNREACHABLE_MESSAGE = "couldn't reach the server - check your connection and try again";

/** what the browser's current search and tag filters ask for. */
export interface RecipeFilters {
  search: string;
  tags: string[];
}

/**
 * the query string for a set of filters.
 *
 * @param {RecipeFilters} filters - search text and tags the recipe must all have.
 * @returns {string} like "search=pie&tags=dessert", empty when nothing's set.
 */
function filterQuery({ search, tags }: RecipeFilters): string {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (tags.length > 0) params.set("tags", tags.join(","));
  return params.toString();
}

/**
 * lists recipes matching the filters.
 *
 * @param {RecipeFilters} filters - search text and tags.
 * @returns {Promise<Recipe[]>} matching recipes.
 */
export const fetchRecipes = (filters: RecipeFilters): Promise<Recipe[]> =>
  fetchJson(`${RECIPES_URL}?${filterQuery(filters)}`, {}, "couldn't load the recipes");

/**
 * lists every tag with how many recipes use it.
 *
 * @returns {Promise<TagWithCount[]>} the tags.
 */
export const fetchRecipeTags = (): Promise<TagWithCount[]> =>
  fetchJson(`${RECIPES_URL}/tags`, {}, "couldn't load the tags");

/**
 * picks a random recipe within the filters.
 *
 * @param {RecipeFilters} filters - search text and tags.
 * @returns {Promise<Recipe | null>} the recipe, or null when nothing matches.
 * @throws {ApiError} when the backend can't be reached or fails.
 */
export async function fetchRandomRecipe(filters: RecipeFilters): Promise<Recipe | null> {
  const url = `${RECIPES_URL}/random?${filterQuery(filters)}`;
  const res = await sendRequest(url, {}, UNREACHABLE_MESSAGE);
  if (res.status === HTTP_NOT_FOUND) return null;
  return readJson<Recipe>(res, "couldn't pick a random recipe");
}

/**
 * adds a recipe. open to anyone; the backend rate limits it.
 *
 * @param {FormData} form - name, description, link, tags and files, all optional.
 * @returns {Promise<Recipe>} the stored recipe.
 * @throws {ApiError} with a message fit to show in the form.
 */
export async function createRecipe(form: FormData): Promise<Recipe> {
  const res = await submitRequest(RECIPES_URL, { method: "POST", body: form }, {
    unreachable: UNREACHABLE_MESSAGE,
    rateLimited: "too many recipes submitted from your network - give it a minute and try again",
    fallback: "something went wrong - try again in a moment",
  });
  return res.json();
}

/**
 * sends an admin-only change to a recipe.
 *
 * @param {string} path - path under /recipes.
 * @param {string | null} token - the admin jwt.
 * @param {RequestInit} init - method and body.
 * @param {string} fallback - what to say when the backend gives no reason.
 * @returns {Promise<Response>} the ok response.
 * @throws {ApiError} with a message fit to show; status 401 when the login expired.
 */
function adminRecipeRequest(path: string, token: string | null, init: RequestInit, fallback: string): Promise<Response> {
  return submitRequest(
    `${RECIPES_URL}${path}`,
    { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } },
    { unreachable: UNREACHABLE_MESSAGE, fallback }
  );
}

/** the fields the admin can change on a recipe. */
export interface RecipeChanges {
  name: string | null;
  description: string | null;
  link: string | null;
  tags: string[];
}

/**
 * saves edits to a recipe's name, description, link and tags.
 *
 * @param {number} recipeId - the recipe.
 * @param {string | null} token - the admin jwt.
 * @param {RecipeChanges} changes - the new values.
 * @returns {Promise<Recipe>} the updated recipe.
 */
export async function updateRecipe(recipeId: number, token: string | null, changes: RecipeChanges): Promise<Recipe> {
  const res = await adminRecipeRequest(
    `/${recipeId}`,
    token,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) },
    "couldn't save - try again"
  );
  return res.json();
}

/**
 * deletes a recipe.
 *
 * @param {number} recipeId - the recipe.
 * @param {string | null} token - the admin jwt.
 * @returns {Promise<void>} resolves once it's gone.
 */
export async function deleteRecipe(recipeId: number, token: string | null): Promise<void> {
  await adminRecipeRequest(`/${recipeId}`, token, { method: "DELETE" }, "couldn't delete - try again");
}

/**
 * adds photos to a recipe.
 *
 * @param {number} recipeId - the recipe.
 * @param {string | null} token - the admin jwt.
 * @param {FormData} form - the files, under "files".
 * @returns {Promise<Recipe>} the recipe with its new photos.
 */
export async function addRecipePhotos(recipeId: number, token: string | null, form: FormData): Promise<Recipe> {
  const res = await adminRecipeRequest(`/${recipeId}/photos`, token, { method: "POST", body: form }, "couldn't add photos - try again");
  return res.json();
}

/**
 * makes a photo the recipe's cover image.
 *
 * @param {number} recipeId - the recipe.
 * @param {number} photoId - the photo to promote.
 * @param {string | null} token - the admin jwt.
 * @returns {Promise<Recipe>} the updated recipe.
 */
export async function setRecipeCoverPhoto(recipeId: number, photoId: number, token: string | null): Promise<Recipe> {
  const res = await adminRecipeRequest(
    `/${recipeId}/photos/${photoId}/thumbnail`,
    token,
    { method: "POST" },
    "couldn't set cover photo - try again"
  );
  return res.json();
}

/**
 * removes one photo from a recipe.
 *
 * @param {number} recipeId - the recipe.
 * @param {number} photoId - the photo to remove.
 * @param {string | null} token - the admin jwt.
 * @returns {Promise<void>} resolves once it's gone.
 */
export async function removeRecipePhoto(recipeId: number, photoId: number, token: string | null): Promise<void> {
  await adminRecipeRequest(`/${recipeId}/photos/${photoId}`, token, { method: "DELETE" }, "couldn't remove photo - try again");
}
