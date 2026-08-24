/**
 * `sitemap.xml`.
 *
 * One entry, because there is one page: `docs/PRD.md` specifies a single-page
 * site and every section is an anchor on it. The 404 is deliberately absent —
 * a sitemap lists pages worth indexing.
 *
 * `lastModified` is left off rather than stamped with the build time: the build
 * runs hourly whether or not the content changed, and a date that moves every
 * hour tells a crawler nothing true.
 */

import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: absoluteUrl("/"),
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
