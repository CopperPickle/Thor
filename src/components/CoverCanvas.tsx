import { useEffect, useRef } from 'react';
import { ASPECT_RATIOS } from '../data/presets';
import type { CatalogCover } from '../types/cover';
import { getRatioAspectClass, renderCoverToCanvas } from '../utils/coverRenderer';
import { getCachedBrandImage, loadStreamingBrandImage } from '../utils/streamingLogos';

interface CoverCanvasProps {
  cover: CatalogCover;
  resolution?: 'thumb' | 'preview';
  className?: string;
}

export function CoverCanvas({ cover, resolution = 'thumb', className = '' }: CoverCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const brandImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const spec = ASPECT_RATIOS[cover.aspectRatio];
    const scale = resolution === 'preview' ? 0.85 : 0.42;
    const targetWidth = Math.round(spec.width * scale);
    const targetHeight = Math.round(spec.height * scale);

    const draw = () => {
      if (cancelled || !canvasRef.current) return;
      renderCoverToCanvas(canvasRef.current, cover, {
        targetWidth,
        targetHeight,
        loadedImage: loadedImageRef.current,
        brandImage: brandImageRef.current,
      });
    };

    // Load official streaming brand SVG logo if selected
    const brand = cover.design.brandLogo;
    if (brand && brand !== 'none') {
      const cached = getCachedBrandImage(brand);
      if (cached) {
        brandImageRef.current = cached;
      } else {
        brandImageRef.current = null;
        loadStreamingBrandImage(brand).then((img) => {
          if (cancelled) return;
          brandImageRef.current = img;
          draw();
        });
      }
    } else {
      brandImageRef.current = null;
    }

    // Load optional custom backdrop or OLED character poster artwork
    if (cover.design.customImageUrl) {
      if (
        loadedImageRef.current &&
        loadedImageRef.current.dataset.src === cover.design.customImageUrl &&
        loadedImageRef.current.complete &&
        loadedImageRef.current.naturalWidth > 0
      ) {
        draw();
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.dataset.src = cover.design.customImageUrl;
        img.onload = () => {
          loadedImageRef.current = img;
          draw();
        };
        img.onerror = () => {
          loadedImageRef.current = null;
          draw();
        };
        img.src = cover.design.customImageUrl;
      }
    } else {
      loadedImageRef.current = null;
      draw();
    }

    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => {
        if (!cancelled) draw();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [cover, resolution]);

  return (
    <div
      className={`relative overflow-hidden bg-[#000000] ${getRatioAspectClass(cover.aspectRatio)} ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full object-cover"
        aria-label={`${cover.title} catalog cover preview`}
      />
    </div>
  );
}
