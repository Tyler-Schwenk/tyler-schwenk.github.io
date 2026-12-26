import type { Metadata } from "next";
import { DEN_SITE_URL, ogCard, pageMetadata, type PageMetadataOptions, type PreviewImage } from "@/lib/siteMetadata";

export const DEN_SITE_NAME = "Opium Den";

const CARD = ogCard("den", "the Opium Den's green hi-fi display");

/** a full url, so the main site's forwarding pages can use it too. */
export const DEN_PREVIEW_IMAGE: PreviewImage = { ...CARD, url: `${DEN_SITE_URL}${CARD.url}` };

/** pageMetadata for a page on opiumden.live, or one that forwards there: the den's site name and preview card. */
export function denPageMetadata(options: Omit<PageMetadataOptions, "image">): Metadata {
  const metadata = pageMetadata({ ...options, image: DEN_PREVIEW_IMAGE });
  return { ...metadata, openGraph: { ...metadata.openGraph, siteName: DEN_SITE_NAME } };
}
