import Hero from "@/components/hero";
import Rail from "@/components/rail";
import SmoothScroll from "@/components/smooth-scroll";

/**
 * Phase 1: the foundation. The hero is real; about, work and contact are empty
 * sections that exist so the rail has something to track and so the document
 * outline is settled before Phase 2 fills them in.
 */
export default function Home() {
  return (
    <SmoothScroll>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <Rail />

      {/* tabIndex lets the skip link actually move focus here, rather than
          only moving the scroll position. */}
      <main id="main" tabIndex={-1}>
        <Hero />
        <section id="about" className="section-stub shell" aria-label="About" />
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
