import About from "@/components/about";
import Grain from "@/components/grain";
import Hero from "@/components/hero";
import Rail from "@/components/rail";
import SceneCanvas from "@/components/scene-canvas";
import SmoothScroll from "@/components/smooth-scroll";

/**
 * One canvas, fixed behind everything and alive for the whole visit, with the
 * page's real DOM above it. The camera reads the scroll; it never drives it,
 * and no content is moved into WebGL.
 *
 * Work and contact are still empty. The camera travels to their stations and
 * finds open space, which is the intended state until they are built.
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

      {/* tabIndex lets the skip link actually move focus here, rather than
          only moving the scroll position. */}
      <main id="main" tabIndex={-1} className="page-content">
        <Hero />
        <About />
        <section
          id="work"
          className="section-stub shell"
          aria-label="Selected work"
        />
        <section
          id="contact"
          className="section-stub shell"
          aria-label="Contact"
        />
      </main>
    </SmoothScroll>
  );
}
