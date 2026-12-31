"use client";

import React, { useEffect, useRef, useState } from "react";

export interface OverlayViewportProps {
  children: React.ReactNode;
  className?: string;
  background?: string;
}

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;

export function OverlayViewport({
  children,
  className = "",
  background = "transparent",
}: OverlayViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextScale = Math.min(
        rect.width / CANVAS_WIDTH,
        rect.height / CANVAS_HEIGHT
      );
      setScale(nextScale);
    };

    updateScale();

    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    window.addEventListener("resize", updateScale);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden flex items-center justify-center bg-transparent select-none ${className}`}
    >
      <div
        style={{
          width: `${CANVAS_WIDTH}px`,
          height: `${CANVAS_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
          flexShrink: 0,
          background,
        }}
        className="relative overflow-hidden"
      >
        {children}
      </div>
    </div>
  );
}
