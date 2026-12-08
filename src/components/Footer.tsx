import React from 'react';
import { siteConfig } from '../config/siteConfig';
import { useRouter } from '../router/Router';

export const Footer: React.FC = () => {
  const { navigate } = useRouter();

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
          {siteConfig.brandName}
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

        <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
          {siteConfig.tagline}
        </div>
      </div>
    </footer>
  );
};
