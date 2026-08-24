import About from "@/components/about";
import Contact from "@/components/contact";
import Hero from "@/components/hero";
import SelectedWork from "@/components/selected-work";
import SiteFooter from "@/components/site-footer";

export default function Home() {
  return (
    <>
      {/* The footer sits outside <main> so it is a contentinfo landmark; a
          <footer> nested inside <main> is only a generic block. */}
      <main className="flex-1">
        <Hero />
        <SelectedWork />
        <About />
        <Contact />
      </main>
      <SiteFooter />
    </>
  );
}
