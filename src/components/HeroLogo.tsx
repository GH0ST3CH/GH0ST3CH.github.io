import React, { useEffect, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

interface HeroLogoProps {
  size?: number;
}

/**
 * Renders a light-gray transparent-background version of the brand logo
 * framed cleanly to complement the #1a1d26 cards and #f97316 accent.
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

          // Map foreground to soft light gray (#D4D4D8) matching the site's neutral silver-gray
          const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const t = isLightBg ? 1 - rawLum : rawLum;
          const gray = Math.round(165 + 50 * Math.min(1, Math.max(0, t)));
          data[i] = gray;
          data[i + 1] = gray;
          data[i + 2] = gray + 4;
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
    <div style={{ marginBottom: '1.1rem', display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          padding: '14px',
          borderRadius: '20px',
          background: '#1a1d26',
          border: '1.5px solid rgba(249, 115, 22, 0.55)',
          boxShadow: '0 8px 28px rgba(0, 0, 0, 0.35)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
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
            mixBlendMode: processedSrc ? 'normal' : 'lighten',
            filter: processedSrc ? 'none' : 'invert(1) grayscale(100%) brightness(0.85)',
          }}
        />
      </div>
    </div>
  );
};
