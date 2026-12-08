import React, { useState } from 'react';
import { siteConfig } from '../config/siteConfig';

export const Logo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.65rem',
        userSelect: 'none',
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
            border: '1px solid rgba(16, 185, 129, 0.4)',
            objectFit: 'cover',
            backgroundColor: '#f1f5f9',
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
          <rect width="64" height="64" rx="12" fill="#0F172A" />
          <text
            x="14"
            y="38"
            fill="#10B981"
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
            color: '#0F172A',
          }}
        >
          Ghos<span style={{ color: '#059669' }}>Tech</span>Repair
        </span>
      )}
    </span>
  );
};
