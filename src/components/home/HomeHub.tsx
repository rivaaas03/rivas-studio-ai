"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { motion } from "framer-motion";
import {
  ScrollOpacityText,
  WordsPullUp,
  WordsPullUpMultiStyle,
} from "./MotionPrimitives";

const NAV_ITEMS = [
  { label: "Sesiones", href: "#modulos" },
  { label: "Retoque Piel", href: "#modulo-piel" },
  { label: "IA por Zonas", href: "#modulo-zonas" },
  { label: "Capas", href: "#modulo-capas" },
  { label: "Ajustes", href: "/studio" },
];

const MODULE_CARDS = [
  {
    id: "modulo-piel",
    index: "(01)",
    title: "Retoque de Piel.",
    thumb: "/home/thumb-skin.jpg",
    thumbAlt: "Ilustración monocroma de textura real de piel",
    features: [
      "Limpieza puntual sin halos artificiales",
      "Suavidad preservando el poro natural",
      "Matizador entre tonos y control de brillos",
    ],
  },
  {
    id: "modulo-zonas",
    index: "(02)",
    title: "IA por Zonas.",
    thumb: "/home/thumb-zones.jpg",
    thumbAlt: "Lente óptica de estudio con reflejo ámbar",
    features: [
      "Fondo: desenfoque y limpieza de distracciones",
      "Ropa: suavizar arrugas, pelusas y ajuste de tono",
      "Ojos: aclarar mirada, rojeces y catchlight",
    ],
  },
  {
    id: "modulo-capas",
    index: "(03)",
    title: "Sesiones y Capas.",
    thumb: "/home/thumb-layers.jpg",
    thumbAlt: "Placas de cristal translúcido apiladas en estudio oscuro",
    features: [
      "Stack reordenable con drag-and-drop",
      "Opacidad, máscaras y 5 modos de fusión",
      "Sincronización en lote y sidecar JSON",
    ],
  },
];

export function HomeHub() {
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
          SECTION 3: FEATURES / MÓDULOS (4-column grid on .bg-noise)
          ======================================================= */}
      <section
        id="modulos"
        className="bg-noise w-full overflow-hidden px-4 py-20 md:px-6 md:py-28"
      >
        <div className="relative z-10 mx-auto max-w-[1380px]">
          <div className="mb-10 max-w-3xl md:mb-12">
            <h2 className="text-[clamp(1.65rem,3vw,2.55rem)] font-normal leading-[1.18] tracking-[-0.025em] text-[#E1E0CC]">
              Flujos de estudio para creadores visuales.
            </h2>
            <p className="mt-1 text-[clamp(1.5rem,2.7vw,2.3rem)] font-light leading-[1.18] tracking-[-0.025em] text-gray-500">
              Hecho para precisión real. Impulsado por arte.
            </p>
          </div>

          <div className="grid grid-cols-1 border border-white/[0.06] md:grid-cols-2 lg:grid-cols-4">
            {/* Card 1: Full-bleed editorial media card */}
            <Link
              href="/studio"
              className="noise-overlay group relative flex min-h-[420px] flex-col justify-end overflow-hidden bg-[#181716] lg:min-h-[470px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/home/feature-canvas.jpg"
                alt="Retrato editorial cálido en estudio"
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <div className="relative z-10 flex items-center justify-between p-6">
                <span className="text-[18px] font-normal tracking-[-0.01em] text-[#E1E0CC]">
                  Tu lienzo creativo.
                </span>
                <ArrowRight className="h-4 w-4 -rotate-45 text-[#E1E0CC] opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
              </div>
            </Link>

            {/* Cards 2–4: Structured #212121 feature modules */}
            {MODULE_CARDS.map((card) => (
              <div
                key={card.id}
                id={card.id}
                className="group flex min-h-[420px] flex-col justify-between border-t border-white/[0.06] bg-[#212121] p-6 transition-colors duration-300 hover:bg-[#252525] md:border-l md:border-t-0 lg:min-h-[470px] lg:border-l"
              >
                <div>
                  {/* Micro fine-art thumbnail */}
                  <div className="mb-5 h-12 w-12 overflow-hidden rounded-[2px] border border-white/[0.08] bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card.thumb}
                      alt={card.thumbAlt}
                      className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110"
                    />
                  </div>

                  {/* Title + index */}
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[18px] font-normal tracking-[-0.015em] text-[#E1E0CC]">
                      {card.title}
                    </h3>
                    <span className="font-mono text-[11px] tabular-nums text-gray-500">
                      {card.index}
                    </span>
                  </div>
                </div>

                {/* Check list + bottom action */}
                <div className="mt-16 space-y-6">
                  <ul className="space-y-3">
                    {card.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-[12.5px] font-light leading-snug text-gray-400"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DEDBC8]/70" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    href="/studio"
                    className="studio-press inline-flex items-center gap-2 text-[12.5px] font-normal text-[#E1E0CC] transition-colors hover:text-[#DEDBC8]"
                  >
                    <span>Abrir módulo</span>
                    <ArrowRight className="h-3.5 w-3.5 -rotate-45 text-gray-400 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E1E0CC]" />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Minimal footer bar */}
          <footer className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/[0.08] pt-6 text-[11px] text-gray-500 sm:flex-row sm:items-center">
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
