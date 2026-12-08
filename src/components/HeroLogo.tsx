import React, { useEffect, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

interface HeroLogoProps {
  size?: number;
}

/**
 * Renders a high-contrast, transparent-background version of the brand logo
 * with a subtle outline so dark logos pop cleanly on the #12141a background.
 */
export const HeroLogo: React.FC<HeroLogoProps> = ({ size = 88 }) => {
  const [processedSrc, setProcessedSrc] = useState<string | null>(null);
  const [useFallbackImg, setUseFallbackImg] = useState(false);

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
        if (!ctx) {
          if (!cancelled) setUseFallbackImg(true);
          return;
        }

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

          // Convert dark/black logo pixels into crisp light silver-gray so they pop on dark slate
          const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          const gray = isLightBg ? Math.max(195, 255 - lum) : Math.max(195, lum);
          data[i] = gray;
          data[i + 1] = gray;
          data[i + 2] = gray;
        }

        ctx.putImageData(imageData, 0, 0);
        if (!cancelled) {
          setProcessedSrc(canvas.toDataURL('image/png'));
        }
      } catch {
        if (!cancelled) setUseFallbackImg(true);
      }
    };

    img.onerror = () => {
      if (!cancelled) setUseFallbackImg(true);
    };

    img.src = siteConfig.logoUrl;

    return () => {
      cancelled = true;
    };
  }, [size]);

  return (
    <div style={{ marginBottom: '0.9rem', display: 'flex', justifyContent: 'center' }}>
      <img
        src={processedSrc || siteConfig.logoUrl}
        alt={siteConfig.brandName}
        width={size}
        height={size}
        style={{
          objectFit: 'contain',
          background: 'transparent',
          border: 'none',
          mixBlendMode: useFallbackImg && !processedSrc ? 'lighten' : 'normal',
          filter:
            processedSrc
              ? 'drop-shadow(0 0 1.5px rgba(251, 146, 60, 0.9)) drop-shadow(0 4px 14px rgba(0, 0, 0, 0.55))'
              : 'invert(1) grayscale(100%) contrast(1.2) drop-shadow(0 0 1.5px rgba(251, 146, 60, 0.9))',
        }}
      />
    </div>
  );
};
