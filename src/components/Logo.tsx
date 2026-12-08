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
          width={38}
          height={38}
          onError={() => setImgFailed(true)}
          style={{
            borderRadius: '10px',
            border: '1px solid rgba(0, 212, 255, 0.35)',
            objectFit: 'cover',
            backgroundColor: '#0A0C10',
          }}
        />
      ) : (
        <svg
          width="38"
          height="38"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <rect width="64" height="64" rx="12" fill="#0A0C10" />
          <rect
            x="2.5"
            y="2.5"
            width="59"
            height="59"
            rx="9.5"
            stroke="#1F2937"
            strokeWidth="2"
          />
          <text
            x="14"
            y="38"
            fill="#F8FAFC"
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
            display: 'flex',
            flexDirection: 'column',
            lineHeight: 1.15,
          }}
        >
          <span
            style={{
              fontWeight: 700,
              fontSize: '1.05rem',
              letterSpacing: '-0.01em',
              color: '#F8FAFC',
            }}
          >
            Ghos<span style={{ color: '#00D4FF' }}>Tech</span>Repair
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.68rem',
              color: '#64748B',
              letterSpacing: '0.06em',
            }}
          >
            SEC // HARDWARE // LAB
          </span>
        </span>
      )}
    </span>
  );
};
