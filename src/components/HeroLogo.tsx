import React, { useEffect, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

interface HeroLogoProps {
  size?: number;
}

/**
 * Renders a larger, transparent-background, dual-tone (warm amber + cool slate-silver)
 * version of the brand logo that complements the website palette.
 */
export const HeroLogo: React.FC<HeroLogoProps> = ({ size = 132 }) => {
  const [processedSrc, setProcessedSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || size;
        canvas.height = img.naturalHeight || size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        const bgR = data[0];
        const bgG = data[1];
        const bgB = data[2];
        const bgA = data[3];
        const isLightBg = bgA > 200 && bgR > 180 && bgG > 180 && bgB > 180;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a === 0) continue;

          if (bgA > 200) {
            const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
            if (dist < 85) {
              data[i + 3] = 0;
              continue;
            }
          }

          // Map foreground luminance to a dual-tone gradient:
          // Deep slate-silver (#94A3B8) -> Warm Amber (#FB923C)
          const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const t = isLightBg ? 1 - rawLum : rawLum;

          // Blend between cool slate-silver (148, 163, 184) and warm amber (251, 146, 60)
          const mix = Math.min(1, Math.max(0, t * 1.15));
          data[i] = Math.round(148 + (251 - 148) * mix);
          data[i + 1] = Math.round(163 + (146 - 163) * mix);
          data[i + 2] = Math.round(184 + (60 - 184) * mix);
        }

        ctx.putImageData(imageData, 0, 0);
        if (!cancelled) {
          setProcessedSrc(canvas.toDataURL('image/png'));
        }
      } catch {
        // Fallback handled by CSS filter
      }
    };

    img.src = siteConfig.logoUrl;

    return () => {
      cancelled = true;
    };
  }, [size]);

  return (
    <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'center' }}>
      <img
        src={processedSrc || siteConfig.logoUrl}
        alt={siteConfig.brandName}
        width={size}
        height={size}
        style={{
          width: `clamp(${Math.round(size * 0.72)}px, 14vw, ${size}px)`,
          height: `clamp(${Math.round(size * 0.72)}px, 14vw, ${size}px)`,
          objectFit: 'contain',
          background: 'transparent',
          border: 'none',
          mixBlendMode: processedSrc ? 'normal' : 'lighten',
          filter: processedSrc
            ? 'drop-shadow(0 0 2px rgba(249, 115, 22, 0.45)) drop-shadow(0 8px 20px rgba(0, 0, 0, 0.5))'
            : 'invert(1) sepia(0.35) saturate(1.4) hue-rotate(340deg)',
        }}
      />
    </div>
  );
};
