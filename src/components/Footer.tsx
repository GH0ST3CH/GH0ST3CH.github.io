import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useRouter } from '../router/Router';

export const Footer: React.FC = () => {
  const { navigate } = useRouter();
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>
            {siteConfig.brandName} ({siteConfig.abbreviation})
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              color: 'var(--text-muted)',
              fontSize: '0.82rem',
            }}
          >
            <ShieldCheck size={14} color="#22c55e" />
            Security-hardened static frontend &amp; isolated serverless backend.
          </span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
            &copy; {year} {siteConfig.brandName}. All rights reserved.
          </span>
        </div>

        <div className="footer-links">
          <a
            href="/flasher"
            onClick={(e) => {
              e.preventDefault();
              navigate('/flasher');
            }}
          >
            Web Flasher
          </a>
          <a
            href="/repair"
            onClick={(e) => {
              e.preventDefault();
              navigate('/repair');
            }}
          >
            Repair &amp; Mods
          </a>
          <a
            href={siteConfig.shopUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Shop
          </a>
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate('/privacy');
            }}
          >
            Privacy Policy
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              navigate('/terms');
            }}
          >
            Terms of Use
          </a>
          {siteConfig.socialLinks.map((social) => (
            <a
              key={social.id}
              href={social.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {social.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
};
