import React, { useEffect, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

interface HeroLogoProps {
  size?: number;
}

/**
 * Renders a monochrome gray, transparent-background version of the brand logo
 * by sampling the corner background color and keying it out onto a PNG data URL.
 */
export const HeroLogo: React.FC<HeroLogoProps> = ({ size = 88 }) => {
  const [processedSrc, setProcessedSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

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

        // Sample top-left corner pixel as background key
        const bgR = data[0];
        const bgG = data[1];
        const bgB = data[2];
        const bgA = data[3];

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a === 0) continue;

          if (bgA > 200) {
            const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
            if (dist < 75) {
              data[i + 3] = 0;
              continue;
            }
          }

          // Convert remaining foreground pixels to clean neutral gray
          const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          const lifted = bgR > 180 && bgG > 180 && bgB > 180 ? Math.max(150, 255 - lum) : Math.max(140, lum);
          data[i] = lifted;
          data[i + 1] = lifted;
          data[i + 2] = lifted;
        }

        ctx.putImageData(imageData, 0, 0);
        if (!cancelled) {
          setProcessedSrc(canvas.toDataURL('image/png'));
        }
      } catch {
        // Fallback to raw image if canvas CORS is blocked
      }
    };
    img.onerror = () => {
      if (!cancelled) setFailed(true);
    };
    img.src = siteConfig.logoUrl;

    return () => {
      cancelled = true;
    };
  }, [size]);

  if (failed) return null;

  return (
    <div style={{ marginBottom: '0.85rem', display: 'flex', justifyContent: 'center' }}>
      <img
        src={processedSrc || siteConfig.logoUrl}
        alt={siteConfig.brandName}
        width={size}
        height={size}
        style={{
          objectFit: 'contain',
          background: 'transparent',
          border: 'none',
          filter: processedSrc ? 'none' : 'grayscale(100%) contrast(1.1)',
        }}
      />
    </div>
  );
};
