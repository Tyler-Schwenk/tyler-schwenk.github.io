import type { MetadataRoute } from "next";
import { DEN_SITE_URL } from "@/lib/siteMetadata";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${DEN_SITE_URL}/sitemap.xml` };
}
