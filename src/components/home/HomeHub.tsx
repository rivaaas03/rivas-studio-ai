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
  { label: "Retoque Piel", href: "#modulo-piel" },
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
    title: "Color y Curvas",
    summary: "Curvas RGB, rangos HSL con tono de piel, claridad y grano fílmico.",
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
    <div className="font-home min-h-screen w-full bg-[#000000] text-[#E1E0CC]">
      {/* =======================================================
          SECTION 1: HERO (Full-screen rounded cinema frame)
          ======================================================= */}
      <section className="flex min-h-[100svh] w-full bg-[#000000] p-4 md:p-6">
        <div className="noise-overlay relative flex w-full flex-col justify-between overflow-hidden rounded-2xl bg-[#0d0c0a] md:rounded-[2rem]">
          {/* Cinematic background with offline graceful fallback */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/home/hero-cinema.jpg"
              alt="Estudio fotográfico editorial minimalista sobre nubes doradas"
              className="animate-cinema-drift h-full w-full object-cover object-center"
            />
            {/* Subtle atmospheric scrims matching reference depth & bottom legibility */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/88" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-black/35" />
          </div>

          {/* Hanging black pill navbar attached flush to top center */}
          <div className="relative z-20 flex justify-center">
            <nav
              aria-label="Navegación principal"
              className="flex items-center gap-4 rounded-b-2xl bg-black px-5 py-3 shadow-[0_12px_30px_rgba(0,0,0,0.45)] sm:gap-7 md:gap-9 md:rounded-b-3xl md:px-10 md:py-3.5"
            >
              {NAV_ITEMS.map((item) =>
                item.href.startsWith("/") ? (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="studio-press whitespace-nowrap text-[11px] font-normal tracking-[0.02em] text-gray-300 transition-colors hover:text-[#E1E0CC] sm:text-[12px]"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    key={item.label}
                    href={item.href}
                    className="studio-press whitespace-nowrap text-[11px] font-normal tracking-[0.02em] text-gray-300 transition-colors hover:text-[#E1E0CC] sm:text-[12px]"
                  >
                    {item.label}
                  </a>
                )
              )}
            </nav>
          </div>

          {/* Bottom Hero Editorial Grid: Giant Rivas* left + Copy & Pill CTA right */}
          <div className="relative z-20 flex flex-col justify-end gap-8 px-6 pb-8 pt-24 sm:px-10 md:flex-row md:items-end md:justify-between md:px-12 md:pb-12">
            <h1 className="font-home text-[clamp(4.6rem,16vw,13.2rem)] font-bold leading-[0.82] tracking-[-0.045em] text-[#E1E0CC]">
              <WordsPullUp text="Rivas" superscriptSuffix="*" />
            </h1>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="flex max-w-sm flex-col items-start gap-5 md:mb-3 md:items-start"
            >
              <p className="text-[13px] font-light leading-relaxed text-[#d7d5c6]/85 md:text-[14px]">
                Tu estudio de retoque editorial y flujo inteligente. Piel, ropa, ojos y
                fondo bajo control no destructivo en capas.
              </p>

              <Link
                href="/studio"
                id="btn-hero-enter-studio"
                className="studio-press group inline-flex items-center gap-3.5 rounded-full bg-[#DEDBC8] py-1.5 pl-6 pr-1.5 text-[13px] font-bold tracking-[0.01em] text-black shadow-lg hover:bg-[#E1E0CC]"
              >
                <span>Entrar al estudio</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-[#E1E0CC] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =======================================================
          SECTION 2: ABOUT / MANIFIESTO (#101010 centered card)
          ======================================================= */}
      <section
        id="manifiesto"
        className="w-full bg-[#000000] px-4 py-16 md:px-6 md:py-24"
      >
        <div className="mx-auto max-w-[1260px] bg-[#101010] px-6 py-20 text-center sm:px-12 md:px-20 md:py-28">
          <p className="mb-8 text-[11px] font-normal tracking-[0.08em] text-gray-400">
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
            className="mx-auto max-w-4xl text-[clamp(2rem,4.9vw,4.1rem)] leading-[1.06] text-[#E1E0CC]"
          />

          <ScrollOpacityText
            text="Diseñado con la sobriedad técnica de un cuarto oscuro profesional y la inmediatez por lotes de una sesión moderna. Cada ajuste, máscara manual e iteración convive en tu stack de capas y se sincroniza en segundos con toda la colección."
            className="mx-auto mt-10 max-w-2xl text-[13px] font-light leading-relaxed text-[#E1E0CC] md:text-[14.5px]"
          />
        </div>
      </section>

      {/* =======================================================
          SECTION 3: FLUJOS / MÓDULOS (Minimal editorial hairline strip on .bg-noise)
          ======================================================= */}
      <section
        id="modulos"
        className="bg-noise w-full overflow-hidden px-4 py-20 md:px-6 md:py-28"
      >
        <div ref={modulesRef} className="relative z-10 mx-auto max-w-[1260px]">
          {/* Quiet editorial heading */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={modulesInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
            transition={{ duration: 0.72, ease: EXPO_OUT }}
            className="mb-14 flex flex-col justify-between gap-6 md:mb-16 md:flex-row md:items-end"
          >
            <div className="max-w-2xl">
              <p className="mb-3 text-[11px] font-normal tracking-[0.1em] text-gray-500 uppercase">
                Flujos del estudio
              </p>
              <h2 className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-normal leading-[1.12] tracking-[-0.025em] text-[#E1E0CC]">
                Cuatro módulos.{" "}
                <span className="font-accent-serif text-[1.08em] text-[#DEDBC8]">
                  Un solo lienzo continuo.
                </span>
              </h2>
            </div>

            <Link
              href="/studio"
              className="studio-press group inline-flex w-fit items-center gap-2.5 text-[12.5px] font-normal text-[#DEDBC8]/85 transition-colors hover:text-[#E1E0CC]"
            >
              <span>Entrar al estudio</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5" />
            </Link>
          </motion.div>

          {/* Hairline editorial index strip — no boxed cards, no bullet lists */}
          <div className="border-t border-[#E1E0CC]/[0.14]">
            {MODULE_ROWS.map((row, idx) => (
              <motion.div
                key={row.id}
                id={row.id}
                initial={{ opacity: 0, y: 16 }}
                animate={modulesInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
                transition={{
                  duration: 0.68,
                  delay: 0.08 + idx * 0.06,
                  ease: EXPO_OUT,
                }}
                className="border-b border-[#E1E0CC]/[0.14]"
              >
                <Link
                  href="/studio"
                  className="group grid grid-cols-[2.25rem_1fr_auto] items-center gap-4 py-7 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#E1E0CC]/[0.025] md:grid-cols-[3.5rem_18rem_1fr_auto] md:gap-8 md:px-2 md:py-9"
                >
                  <span className="font-mono text-[11px] tabular-nums tracking-[0.04em] text-gray-500 transition-colors duration-300 group-hover:text-[#DEDBC8]">
                    {row.index}
                  </span>

                  <h3 className="text-[clamp(1.25rem,2vw,1.65rem)] font-normal tracking-[-0.02em] text-[#E1E0CC] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">
                    {row.title}
                  </h3>

                  <p className="col-span-2 col-start-2 text-[13px] font-light leading-relaxed text-[#DEDBC8]/60 transition-colors duration-300 group-hover:text-[#DEDBC8]/85 md:col-span-1 md:col-start-auto md:text-[13.5px]">
                    {row.summary}
                  </p>

                  <span className="col-start-3 row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-normal text-[#DEDBC8]/70 transition-colors duration-300 group-hover:text-[#E1E0CC] md:col-start-auto md:row-start-auto">
                    <span>Abrir</span>
                    <ArrowRight className="h-3.5 w-3.5 -rotate-45 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>

          {/* Minimal footer bar */}
          <footer className="mt-16 flex flex-col items-start justify-between gap-4 text-[11px] text-gray-500 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="font-bold tracking-[-0.01em] text-[#E1E0CC]">
                Rivas Studio AI
              </span>
              <span>·</span>
              <span>Revelado no destructivo &amp; IA por zonas</span>
            </div>
            <Link
              href="/studio"
              className="text-gray-400 transition-colors hover:text-[#E1E0CC]"
            >
              Ir al editor (/studio) →
            </Link>
          </footer>
        </div>
      </section>
    </div>
  );
}
