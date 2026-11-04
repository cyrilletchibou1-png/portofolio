import "./globals.css";
import "lenis/dist/lenis.css";
import CodeRain from "@/components/codeRain";
import CodeSymbols from "@/components/codesymbol";
import SmoothScroll from "@/components/smoothscroll";
import Navbar from "@/components/Navbar";
import Waves from "@/components/wawes";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>
        <CodeRain />
        <CodeSymbols />
         <Waves />
        <div className="relative z-10 text-white">
          <SmoothScroll>
              <Navbar />
            {children}</SmoothScroll>
        </div>
      </body>
    </html>
  );
}