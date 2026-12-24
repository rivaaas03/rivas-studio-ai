"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion, useInView } from "framer-motion";
import {
  ScrollOpacityText,
  WordsPullUp,
  WordsPullUpMultiStyle,
} from "./MotionPrimitives";

const EXPO_OUT = [0.16, 1, 0.3, 1] as const;

const NAV_ITEMS = [
  { label: "Sesiones", href: "#modulos" },
  { label: "Piel", href: "#modulo-piel" },
  { label: "IA por Zonas", href: "#modulo-zonas" },
  { label: "Capas", href: "#modulo-capas" },
  { label: "Ajustes", href: "/studio" },
];

const MODULE_ROWS = [
  {
    id: "modulo-piel",
    index: "01",
    title: "Retoque de Piel",
    summary: "Textura real, limpieza puntual y control de brillos sin artificios.",
  },
  {
    id: "modulo-zonas",
    index: "02",
    title: "IA por Zonas",
    summary: "Fondo, ropa y ojos aislados con máscaras automáticas y pincel manual.",
  },
  {
    id: "modulo-color",
    index: "03",
    title: "Color, Curvas y Ruedas",
    summary: "Curvas RGB/Luma, ruedas 3-Way, rangos HSL, claridad y grano fílmico.",
  },
  {
    id: "modulo-capas",
    index: "04",
    title: "Sesiones y Capas",
    summary: "Stack reordenable, sincronización en lote y respaldo JSON local.",
  },
];

export function HomeHub() {
  const modulesRef = React.useRef<HTMLDivElement | null>(null);
  const modulesInView = useInView(modulesRef, { once: true, amount: "some" });

  return (
    <div className="min-h-screen w-full bg-[#0b0b0d] font-sans text-[#f4f4f5]">
      {/* =======================================================
          SECTION 1: HERO (Floating pill nav + 15px matte frame)
          ======================================================= */}
      <section className="flex min-h-[100svh] w-full bg-[#0b0b0d] p-3 md:p-5">
        <div className="noise-overlay relative flex w-full flex-col justify-between overflow-hidden rounded-[15px] border border-white/[0.08] bg-[#111113]">
          {/* Cinematic background with offline graceful fallback */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/home/hero-cinema.jpg"
              alt="Estudio fotográfico editorial minimalista"
              className="animate-cinema-drift h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/88" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-black/35" />
          </div>

          {/* Contained Floating Pill Navigation (#18181b, rounded-[15px]) */}
          <div className="relative z-20 flex justify-center px-2.5 pt-4 sm:px-4 md:pt-6">
            <nav
              aria-label="Navegación principal"
              className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[15px] border border-white/[0.08] bg-[#18181b]/92 px-1.5 py-1 shadow-[0_2px_2px_rgba(0,0,0,0.05)] backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-2 sm:px-2.5 sm:py-1.5"
            >
              {NAV_ITEMS.map((item) => {
                const cls =
                  "studio-press shrink-0 whitespace-nowrap rounded-[7.5px] px-2 py-1.5 text-[11.5px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#f4f4f5] sm:px-3 sm:text-[13px]";
                return item.href.startsWith("/") ? (
                  <Link key={item.label} href={item.href} className={cls}>
                    {item.label}
                  </Link>
                ) : (
                  <a key={item.label} href={item.href} className={cls}>
                    {item.label}
                  </a>
                );
              })}
            </nav>
          </div>

          {/* Bottom Hero Editorial Grid: Display Rivas* (Inter Tight 400) + Copy & Coral CTA */}
          <div className="relative z-20 flex flex-col justify-end gap-8 px-6 pb-8 pt-24 sm:px-10 md:flex-row md:items-end md:justify-between md:px-12 md:pb-12">
            <h1 className="type-display text-[clamp(4.4rem,15.5vw,12.5rem)] font-normal leading-[1.0] tracking-[-0.025em] text-[#f4f4f5]">
              <WordsPullUp text="Rivas" superscriptSuffix="*" />
            </h1>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.22, ease: EXPO_OUT }}
              className="flex max-w-sm flex-col items-start gap-5 md:mb-4"
            >
              <p className="text-[14px] font-normal leading-[1.45] tracking-[-0.005em] text-[#f4f4f5]/78 md:text-[15px]">
                Tu estudio de retoque editorial y flujo inteligente. Piel, ropa, ojos y
                fondo bajo control no destructivo en capas.
              </p>

              <Link
                href="/studio"
                id="btn-hero-enter-studio"
                className="studio-press group inline-flex items-center gap-3 rounded-full bg-[#fc5f2b] py-1.5 pl-5 pr-1.5 text-[13.5px] font-medium tracking-[-0.005em] text-white shadow-[0_2px_2px_rgba(0,0,0,0.05)] hover:bg-[#ff7142]"
              >
                <span>Entrar al estudio</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111113] text-[#f4f4f5] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =======================================================
          SECTION 2: MANIFIESTO (Flat #111113 card, rounded-[15px])
          ======================================================= */}
      <section
        id="manifiesto"
        className="w-full bg-[#0b0b0d] px-3 py-14 md:px-5 md:py-20"
      >
        <div className="mx-auto max-w-[1280px] rounded-[15px] border border-white/[0.08] bg-[#111113] px-6 py-20 text-center sm:px-12 md:px-20 md:py-28">
          <p className="type-mono-meta mb-8 uppercase text-[#71717a]">
            Rivas Studio AI
          </p>

          <WordsPullUpMultiStyle
            segments={[
              { text: "Retoque editorial de precisión," },
              { text: "sin perder la textura real.", italic: true },
              {
                text: "Piel, color, luz y flujo inteligente en capas no destructivas.",
              },
            ]}
            className="mx-auto max-w-4xl text-[clamp(2rem,4.7vw,3.9rem)] font-normal leading-[1.0] tracking-[-0.025em] text-[#f4f4f5]"
          />

          <ScrollOpacityText
            text="Diseñado con la sobriedad técnica de un cuarto oscuro profesional y la inmediatez por lotes de una sesión moderna. Cada ajuste, máscara manual e iteración convive en tu stack de capas y se sincroniza en segundos con toda la colección."
            className="mx-auto mt-10 max-w-2xl text-[14px] font-normal leading-[1.55] tracking-[-0.005em] text-[#f4f4f5] md:text-[15px]"
          />
        </div>
      </section>

      {/* =======================================================
          SECTION 3: MÓDULOS (Minimal hairline index strip)
          ======================================================= */}
      <section
        id="modulos"
        className="bg-noise w-full overflow-hidden px-3 py-20 md:px-5 md:py-24"
      >
        <div ref={modulesRef} className="relative z-10 mx-auto max-w-[1280px]">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={modulesInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.7, ease: EXPO_OUT }}
            className="mb-12 flex flex-col justify-between gap-6 md:mb-14 md:flex-row md:items-end"
          >
            <div className="max-w-2xl">
              <p className="type-mono-meta mb-3 uppercase text-[#71717a]">
                Flujos del estudio
              </p>
              <h2 className="type-display text-[clamp(1.85rem,3.4vw,2.9rem)] font-normal leading-[1.0] tracking-[-0.025em] text-[#f4f4f5]">
                Cuatro módulos.{" "}
                <span className="font-accent-serif text-[1.06em] text-[#d4d4d8]">
                  Un solo lienzo continuo.
                </span>
              </h2>
            </div>

            <Link
              href="/studio"
              className="studio-press group inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.08] bg-[#18181b] px-4 py-2 text-[13px] font-normal tracking-[-0.005em] text-[#f4f4f5] shadow-[0_2px_2px_rgba(0,0,0,0.05)] hover:border-white/[0.18]"
            >
              <span>Abrir editor</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5" />
            </Link>
          </motion.div>

          {/* Hairline editorial index strip */}
          <div className="border-t border-white/[0.08]">
            {MODULE_ROWS.map((row, idx) => (
              <motion.div
                key={row.id}
                id={row.id}
                initial={{ opacity: 0, y: 14 }}
                animate={modulesInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                transition={{
                  duration: 0.64,
                  delay: 0.06 + idx * 0.05,
                  ease: EXPO_OUT,
                }}
                className="border-b border-white/[0.08]"
              >
                <Link
                  href="/studio"
                  className="group grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 py-6 transition-colors duration-200 hover:bg-white/[0.02] md:grid-cols-[3.5rem_19rem_1fr_auto] md:gap-8 md:px-2 md:py-8"
                >
                  <span className="type-mono-meta text-[#71717a] transition-colors duration-200 group-hover:text-[#fc5f2b]">
                    {row.index}
                  </span>

                  <h3 className="text-[clamp(1.2rem,1.9vw,1.55rem)] font-normal leading-[1.1] tracking-[-0.02em] text-[#f4f4f5] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">
                    {row.title}
                  </h3>

                  <p className="col-span-2 col-start-2 text-[13.5px] font-normal leading-[1.45] tracking-[-0.005em] text-[#a1a1aa] transition-colors duration-200 group-hover:text-[#d4d4d8] md:col-span-1 md:col-start-auto md:text-[14px]">
                    {row.summary}
                  </p>

                  <span className="col-start-3 row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[7.5px] px-2.5 py-1 text-[12.5px] font-normal tracking-[-0.005em] text-[#a1a1aa] transition-colors duration-200 group-hover:text-[#f4f4f5] md:col-start-auto md:row-start-auto">
                    <span>Abrir</span>
                    <ArrowRight className="h-3.5 w-3.5 -rotate-45 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#fc5f2b]" />
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>

          <footer className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/[0.06] pt-6 text-[12px] text-[#71717a] sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span className="font-medium tracking-[-0.01em] text-[#f4f4f5]">
                Rivas Studio AI
              </span>
              <span className="text-[#3f3f46]">·</span>
              <span>Revelado no destructivo &amp; IA por zonas</span>
            </div>
            <Link
              href="/studio"
              className="type-mono-meta text-[#a1a1aa] transition-colors hover:text-[#fc5f2b]"
            >
              /studio →
            </Link>
          </footer>
        </div>
      </section>
    </div>
  );
}
