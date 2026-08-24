/**
 * `robots.txt`.
 *
 * The whole site is public and there is nothing to hide from a crawler, so the
 * only real job here is pointing at the sitemap. Next's metadata route emits
 * the file at `/robots.txt`.
 */

import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
