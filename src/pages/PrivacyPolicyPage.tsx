import React from 'react';
import { siteConfig } from '../config/siteConfig';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <section className="section" style={{ borderBottom: 'none' }}>
      <div className="container prose">
        <div className="section-kicker">GTR // LEGAL &amp; PRIVACY</div>
        <h1 className="section-title">Privacy Policy</h1>
        <p style={{ color: 'var(--text-muted)' }}>Effective Date: December 8, 2026</p>

        <h2>1. Information Collected</h2>
        <p>
          {siteConfig.brandName} minimizes personal data collection. When you browse this static
          website or use the browser-based Web Flasher, no personal information, serial port
          identifiers, or firmware files are collected or transmitted to our servers.
        </p>
        <p>
          When you voluntarily submit the <strong>Repair &amp; Modifications</strong> request form,
          we collect only the details you provide: your name, email address, optional phone number,
          preferred contact method, device details, requested services, problem description, and any
          optional reference image you attach.
        </p>

        <h2>2. Why Information Is Collected</h2>
        <p>
          Submitted repair information is used strictly to evaluate your repair or hardware
          modification request, communicate with you regarding diagnostics, quotes, and scheduling,
          and prevent spam or automated abuse.
        </p>

        <h2>3. How Information Is Transmitted &amp; Stored</h2>
        <ul>
          <li>
            <strong>Transmission:</strong> Form submissions are sent exclusively over HTTPS/TLS to
            an isolated Cloudflare Worker backend protected by bot verification and rate limiting.
          </li>
          <li>
            <strong>Delivery &amp; Storage:</strong> Requests are forwarded to our private service
            inbox via a transactional email provider. Repair requests are never stored in the
            public GitHub repository or public logs.
          </li>
          <li>
            <strong>Web Flasher Privacy:</strong> Firmware binaries selected in the Web Flasher are
            processed 100% locally in your browser&apos;s memory using the Web Serial API.
          </li>
        </ul>

        <h2>4. Access, Retention &amp; Deletion</h2>
        <p>
          Only authorized {siteConfig.brandName} personnel can access submitted repair requests.
          Communications are retained only as long as necessary to fulfill service inquiries and
          maintain basic business records. You may request deletion of your prior correspondence at
          any time by replying to your confirmation or service thread.
        </p>
      </div>
    </section>
  );
};
