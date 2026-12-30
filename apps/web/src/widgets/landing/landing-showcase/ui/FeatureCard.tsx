"use client";

import Image from "next/image";
import { useCallback, useRef } from "react";

import { cn } from "@/utils";

interface FeatureCardProps {
  title: string;
  description: string;
  mediaSrc: string;
  isVideo?: boolean;
  videoSpeed?: number;
  className?: string;
}

export function FeatureCard({
  title,
  description,
  mediaSrc,
  isVideo = false,
  videoSpeed = 1,
  className,
}: FeatureCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();

    if (!rect || !cardRef.current) return;

    const rectWidth = rect.width;
    const rectHeight = rect.height;

    const x = e.clientX - rect.left - rectWidth * 0.025;
    const y = e.clientY - rect.top - rectHeight * 0.025;

    cardRef.current.style.setProperty("--x", `${x}px`);
    cardRef.current.style.setProperty("--y", `${y}px`);
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={cn(
        "group relative row-span-3 grid grid-rows-subgrid gap-y-0 bg-[#030507] border border-[#ffffff1a] rounded-xl overflow-hidden transition-colors hover:border-white/25",
        className,
      )}
    >
      <h2 className="px-6 pt-6 text-white text-xl leading-tight font-semibold tracking-tight text-balance">
        {title}
      </h2>
      <p className="px-6 pt-1.5 pb-4 text-sm leading-[1.125rem] text-neutral-300">
        {description}
      </p>

      <div
        className={cn("relative max-w-125 w-full mx-auto h-full min-h-0", {
          "mask-[radial-gradient(circle,black_30%,#0008_80%,#0000_100%)] [-webkit-mask-image:radial-gradient(circle,black_30%,#0008_80%,#0000_100%)]":
            !isVideo,
        })}
      >
        {isVideo ? (
          <video
            ref={(r) => {
              if (r) r.playbackRate = videoSpeed;
            }}
            src={mediaSrc}
            autoPlay
            playsInline
            loop
            muted
            className="w-full h-full object-contain object-top"
          />
        ) : (
          <Image
            src={mediaSrc}
            alt={title}
            className="w-full h-full object-cover"
            fill
          />
        )}
      </div>

      {/* glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-400"
        style={{
          background:
            "radial-gradient(150px circle at var(--x) var(--y), color-mix(in oklab, white 1%, transparent), transparent 100%)",
        }}
      />
    </div>
  );
}
