"use client";

import React, { useRef } from "react";
import {
  motion,
  MotionValue,
  useInView,
  useScroll,
  useTransform,
} from "framer-motion";

const EXPO_OUT = [0.16, 1, 0.3, 1] as const;

interface WordsPullUpProps {
  text: string;
  className?: string;
  superscriptSuffix?: string;
  delay?: number;
}

export function WordsPullUp({
  text,
  className = "",
  superscriptSuffix,
  delay = 0.08,
}: WordsPullUpProps) {
  const words = text.split(" ");

  return (
    <span className={`group/brand inline-flex flex-wrap items-start ${className}`}>
      {words.map((word, i) => (
        <span
          key={`${word}-${i}`}
          className="inline-flex items-start"
        >
          <span className="inline-block overflow-hidden pb-[0.06em] pt-[0.04em]">
            <motion.span
              initial={{ y: "105%", opacity: 0 }}
              animate={{ y: "0%", opacity: 1 }}
              transition={{
                duration: 0.9,
                delay: delay + i * 0.09,
                ease: EXPO_OUT,
              }}
              className="inline-block will-change-transform"
            >
              {word}
            </motion.span>
          </span>
          {i === words.length - 1 && superscriptSuffix ? (
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.65, rotate: -55 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{
                duration: 0.85,
                delay: delay + i * 0.09 + 0.24,
                ease: EXPO_OUT,
              }}
              className="ml-[0.05em] mt-[0.08em] inline-flex items-start justify-center origin-center select-none leading-none will-change-transform"
            >
              <span className="block origin-center font-normal text-[0.36em] leading-[0.85] text-[#fc5f2b] transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/brand:rotate-[180deg]">
                {superscriptSuffix}
              </span>
            </motion.span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

export interface StyledSegment {
  text: string;
  italic?: boolean;
}

interface WordsPullUpMultiStyleProps {
  segments: StyledSegment[];
  className?: string;
}

export function WordsPullUpMultiStyle({
  segments,
  className = "",
}: WordsPullUpMultiStyleProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const isInView = useInView(headingRef, { once: true, amount: "some" });

  const tokens: { word: string; italic: boolean }[] = [];
  segments.forEach((seg) => {
    seg.text
      .split(" ")
      .filter(Boolean)
      .forEach((word) => {
        tokens.push({ word, italic: Boolean(seg.italic) });
      });
  });

  return (
    <h2 ref={headingRef} className={className}>
      {tokens.map((tok, i) => (
        <span
          key={`${tok.word}-${i}`}
          className="mr-[0.22em] inline-block overflow-hidden align-baseline pb-[0.08em]"
        >
          <motion.span
            initial={{ y: "108%", opacity: 0 }}
            animate={
              isInView ? { y: "0%", opacity: 1 } : { y: "108%", opacity: 0 }
            }
            transition={{
              duration: 0.72,
              delay: Math.min(i * 0.032, 0.45),
              ease: EXPO_OUT,
            }}
            className={`inline-block ${
              tok.italic
                ? "font-accent-serif text-[1.08em] font-normal tracking-[-0.01em]"
                : "font-sans font-normal tracking-[-0.025em]"
            }`}
          >
            {tok.word}
          </motion.span>
        </span>
      ))}
    </h2>
  );
}

interface CharSpanProps {
  char: string;
  progress: MotionValue<number>;
  range: [number, number];
}

function ScrollChar({ char, progress, range }: CharSpanProps) {
  const opacity = useTransform(progress, range, [0.22, 1]);
  return (
    <motion.span style={{ opacity }} className="inline">
      {char}
    </motion.span>
  );
}

interface ScrollOpacityTextProps {
  text: string;
  className?: string;
}

export function ScrollOpacityText({
  text,
  className = "",
}: ScrollOpacityTextProps) {
  const containerRef = useRef<HTMLParagraphElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 0.9", "end 0.48"],
  });

  const chars = Array.from(text);

  return (
    <p ref={containerRef} className={className}>
      {chars.map((char, idx) => {
        const start = idx / chars.length;
        const end = Math.min(1, start + 1 / Math.max(12, chars.length * 0.35));
        return (
          <ScrollChar
            key={`${idx}-${char}`}
            char={char}
            progress={scrollYProgress}
            range={[start, end]}
          />
        );
      })}
    </p>
  );
}
