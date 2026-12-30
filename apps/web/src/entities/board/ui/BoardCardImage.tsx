"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { cn } from "@/utils";

import { ROUTES } from "@/shared/config";
import { useTheme } from "@/shared/lib/theme";
import { Skeleton } from "@/shared/ui";

interface BoardCardImageProps {
  className?: string;
  boardId: string;
  updatedAt: Date | string;
}

export function BoardCardImage({
  className,
  boardId,
  updatedAt,
}: BoardCardImageProps) {
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  const imageUrl = useMemo(
    () =>
      `${process.env.NEXT_PUBLIC_BASE_URL}/api/boards/${boardId}/preview?theme=${resolvedTheme}&v=${new Date(updatedAt).getTime()}`,
    [resolvedTheme, boardId, updatedAt],
  );
  const isImageLoaded = loadedImageUrl === imageUrl;

  return (
    <div className={cn("", className)}>
      <Link
        className="relative w-full h-full block aspect-video overflow-hidden"
        href={ROUTES.BOARD(boardId)}
      >
        <Skeleton className="absolute inset-0 rounded-none" />
        <Image
          fill
          sizes="100%"
          loading="lazy"
          src={imageUrl}
          alt="Board preview image"
          unoptimized={true}
          onLoad={() => setLoadedImageUrl(imageUrl)}
          className={cn(
            "object-cover opacity-0 transition-opacity duration-500",
            {
              "opacity-100": isImageLoaded,
            },
          )}
        />
      </Link>
    </div>
  );
}
