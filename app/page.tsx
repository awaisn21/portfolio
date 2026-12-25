import About from "@/components/about";
import Contact from "@/components/contact";
import Grain from "@/components/grain";
import Hero from "@/components/hero";
import Rail from "@/components/rail";
import SceneCanvas from "@/components/scene-canvas-lazy";
import SmoothScroll from "@/components/smooth-scroll";
import SoundToggle from "@/components/sound-toggle";
import Work from "@/components/work";

/**
 * One canvas, fixed behind everything and alive for the whole visit, with the
 * page's real DOM above it. The camera reads the scroll; it never drives it,
 * and no content is moved into WebGL.
 *
 * The four sections are the four camera stations, in order. Contact is the
 * last, and the only one that inverts.
 */
export default function Home() {
  return (
    <SmoothScroll>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <SceneCanvas />
      <Grain />
      <Rail />
      <SoundToggle />

      {/* tabIndex lets the skip link actually move focus here, rather than
          only moving the scroll position. */}
      <main id="main" tabIndex={-1} className="page-content">
        <Hero />
        <About />
        <Work />
        <Contact />
      </main>
    </SmoothScroll>
  );
}
