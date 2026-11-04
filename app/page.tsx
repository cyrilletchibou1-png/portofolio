import About from "@/components/about";
import Hero from "@/components/Hero";
import Projects from "@/components/projets";
import Contact from "@/components/conctact";

export default function Home() {
  return (
    <main>
      <Hero />

      <About />
      <Projects />
      <Contact />
    </main>
  );
}