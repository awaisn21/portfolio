import type { Metadata } from "next";
import Link from "next/link";
import Grain from "@/components/grain";
import Rail from "@/components/rail";
import SceneCanvas from "@/components/scene-canvas-lazy";
import SoundToggle from "@/components/sound-toggle";

/**
 * A real page, on the same scene as the rest of the site.
 *
 * The camera sits at a station of its own and the field is held in a loose
 * scatter that never resolves. That is the whole idea: the thing the rest of
 * the site does — chaos finding its structure — is the thing this page cannot
 * do. There is no illustration and no joke, because the field carries it.
 *
 * No SmoothScroll here: the page is one screen, there is nothing to scrub,
 * and Lenis on a document that does not scroll is a listener with no work.
 */

export const metadata: Metadata = {
  title: "Nothing here",
  description: "That page does not exist.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <SceneCanvas lost />
      <Grain />
      <Rail />
      <SoundToggle />

      <main id="main" tabIndex={-1} className="page-content">
        <section className="lost shell" aria-labelledby="lost-title">
          <p className="lost-code">Error / 404</p>
          <h1 className="lost-title" id="lost-title">
            Nothing here.
          </h1>
          <Link className="lost-link" href="/">
            Return to start
          </Link>
        </section>
      </main>
    </>
  );
}
