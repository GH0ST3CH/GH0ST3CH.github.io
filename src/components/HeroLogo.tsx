import React, { useEffect, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

interface HeroLogoProps {
  size?: number;
}

/**
 * Renders the logo with its solid background removed, filled in very light gray
 * (#D4D4D8) with a crisp orange (#F97316) outline around the silhouette.
 */
export const HeroLogo: React.FC<HeroLogoProps> = ({ size = 180 }) => {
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

          // Very light gray (#D4D4D8), not quite pure white
          data[i] = 212;
          data[i + 1] = 212;
          data[i + 2] = 216;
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
        style={{
          width: `${size}px`,
          height: `${size}px`,
          maxWidth: '48vw',
          maxHeight: '48vw',
          objectFit: 'contain',
          background: 'transparent',
          border: 'none',
          filter: processedSrc
            ? 'drop-shadow(0 0 1.5px #f97316) drop-shadow(0 0 1.5px #f97316)'
            : 'invert(1) grayscale(100%) brightness(0.84) drop-shadow(0 0 1.5px #f97316)',
        }}
      />
    </div>
  );
};
