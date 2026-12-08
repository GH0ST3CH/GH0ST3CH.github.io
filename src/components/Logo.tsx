import React, { useState } from 'react';
import { siteConfig } from '../config/siteConfig';

export const Logo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className="navbar-brand"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.65rem',
        userSelect: 'none',
        color: '#FFFFFF',
      }}
    >
      {!imgFailed && siteConfig.logoUrl ? (
        <img
          src={siteConfig.logoUrl}
          alt={`${siteConfig.brandName} logo`}
          width={36}
          height={36}
          onError={() => setImgFailed(true)}
          style={{
            borderRadius: '8px',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            objectFit: 'cover',
            backgroundColor: '#1a1d26',
          }}
        />
      ) : (
        <svg
          width="36"
          height="36"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <rect width="64" height="64" rx="12" fill="#1a1d26" />
          <text
            x="14"
            y="38"
            fill="#FFFFFF"
            fontFamily="monospace"
            fontWeight="700"
            fontSize="18"
            letterSpacing="1"
          >
            {siteConfig.abbreviation}
          </text>
        </svg>
      )}
      {!compact && (
        <span
          style={{
            fontWeight: 700,
            fontSize: '1.08rem',
            letterSpacing: '-0.01em',
            color: '#FFFFFF',
          }}
        >
          GhosTechRepair
        </span>
      )}
    </span>
  );
};
