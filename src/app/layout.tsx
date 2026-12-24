import type { Metadata } from "next";
import { Almarai, Instrument_Serif, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const almarai = Almarai({
  variable: "--font-almarai",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "700", "800"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Rivas Studio AI — Retoque editorial y flujo inteligente",
  description:
    "Tu estudio de retoque editorial no destructivo. Piel, ropa, ojos y fondo bajo control en capas con sincronización por lotes y arquitectura lista para IA local.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${almarai.variable} ${instrumentSerif.variable} ${inter.variable} ${jetbrainsMono.variable} dark scroll-smooth antialiased`}
    >
      <body className="min-h-screen overflow-x-clip bg-[#000000] text-[#E1E0CC] selection:bg-[#DEDBC8] selection:text-[#000000]">
        {children}
      </body>
    </html>
  );
}
