import React from 'react';
import { siteConfig } from '../config/siteConfig';

export const TermsOfUsePage: React.FC = () => {
  return (
    <section className="section" style={{ borderBottom: 'none' }}>
      <div className="container prose">
        <div className="section-kicker">GTR // LEGAL &amp; TERMS</div>
        <h1 className="section-title">Terms of Use</h1>
        <p style={{ color: 'var(--text-muted)' }}>Effective Date: December 8, 2026</p>

        <h2>1. Responsible &amp; Authorized Use</h2>
        <p>
          {siteConfig.brandName} provides cybersecurity education, hardware tooling, and repair
          services for lawful, ethical, and authorized purposes only. You agree not to use any
          tools, firmware utilities, or documentation on this platform for unauthorized access or
          malicious activity.
        </p>

        <h2>2. Web Flasher Hardware Risk Disclaimer</h2>
        <p>
          Flashing microcontroller firmware, erasing flash memory, or writing custom partition
          tables carries inherent hardware risk. Supplying incompatible firmware images, wrong
          hexadecimal offsets, or interrupting power/serial communication during a write can render
          a device unbootable or permanently damaged. You assume full responsibility for verifying
          hardware compatibility and firmware integrity prior to flashing.
        </p>

        <h2>3. Repair &amp; Modification Requests</h2>
        <p>
          Submitting a repair request does not create a binding service contract until diagnostics,
          pricing, and turnaround terms are confirmed directly with you. Liquid-damaged or
          physically damaged devices may carry additional diagnostic risks that will be communicated
          before work proceeds.
        </p>

        <h2>4. External Links</h2>
        <p>
          The Shop navigation link directs to an external partner storefront (
          <a href={siteConfig.shopUrl} target="_blank" rel="noopener noreferrer">
            makinggk.com
          </a>
          ). External sites operate under their own terms and privacy policies.
        </p>
      </div>
    </section>
  );
};
