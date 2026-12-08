import React from 'react';
import {
  ArrowRight,
  Cpu,
  Code2,
  ExternalLink,
  Shield,
  Smartphone,
  Terminal,
  Video,
  Wrench,
  Zap,
} from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useRouter } from '../router/Router';

const FOCUS_AREAS = [
  'Cybersecurity & Ethical Hacking',
  'Penetration Testing & Security Research',
  'Mobile Device Repair',
  'Computer Repair',
  'Custom Electronics & Hardware Mods',
  'ESP32, BW16 & Microcontrollers',
  'Open-Source Hacker Gadget Projects',
  'Embedded Systems & Firmware',
  'Micro-Soldering & Electronics',
  'Technology Education & Experimentation',
];

const SERVICES_GRID = [
  {
    icon: Shield,
    title: 'Cybersecurity Research',
    description:
      'Vulnerability analysis, defensive architecture, ethical hacking methodologies, and security tooling built for real-world resilience.',
  },
  {
    icon: Zap,
    title: 'Hardware Modifications',
    description:
      'Custom PCB modifications, RF/wireless experimentation, port conversions, and purpose-built hardware engineering.',
  },
  {
    icon: Smartphone,
    title: 'Phone & Computer Repair',
    description:
      'Diagnostics, screen and battery replacements, charging port repair, liquid-damage recovery, and system-level troubleshooting.',
  },
  {
    icon: Code2,
    title: 'Open-Source Projects',
    description:
      'Transparent, community-driven firmware, utilities, and hardware designs shared to advance practical engineering.',
  },
  {
    icon: Cpu,
    title: 'Microcontroller Development',
    description:
      'Hands-on firmware engineering for Espressif ESP32 variants, Realtek BW16 (RTL8720DN), and custom embedded targets.',
  },
  {
    icon: Video,
    title: 'Technology Content Creation',
    description:
      'Technical breakdowns, repair teardowns, hardware builds, and security walkthroughs published for makers and learners.',
  },
];

function renderSocialIcon(id: string) {
  if (id === 'youtube') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    );
  }
  if (id === 'tiktok') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  );
}

export const HomePage: React.FC = () => {
  const { navigate } = useRouter();

  return (
    <>
      {/* Hero */}
      <section className="hero">
        <div className="container">
          <div className="hero-badge">
            <Terminal size={14} />
            <span>GTR // CYBERSECURITY &amp; HARDWARE LAB</span>
          </div>
          <h1>{siteConfig.brandName}</h1>
          <p className="hero-tagline">{siteConfig.tagline}</p>
          <p className="hero-desc">{siteConfig.description}</p>
          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/flasher')}
            >
              <Cpu size={18} />
              Explore Web Flasher
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/repair')}
            >
              <Wrench size={18} />
              Request a Repair
            </button>
            <a
              href={siteConfig.shopUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-success"
            >
              Visit the Shop
              <ExternalLink size={16} />
            </a>
          </div>
        </div>
      </section>

      {/* A. About GhosTechRepair */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div className="section-kicker">01 // ABOUT</div>
            <h2 className="section-title">Hands-On Engineering &amp; Responsible Research</h2>
            <p className="section-subtitle">
              Operated by a cybersecurity student, hardware modification builder, content creator,
              and phone/computer repair technician focused on practical learning and open-source
              development.
            </p>
          </div>
          <div className="card">
            <p style={{ color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              Every device, circuit board, and firmware image is an opportunity to understand how
              systems work at the silicon and protocol level. GhosTechRepair bridges software
              security, embedded microcontroller development, and physical electronics repair—with a
              strong commitment to ethical research, privacy rights, and community-accessible tools.
            </p>
            <ul className="pill-list">
              {FOCUS_AREAS.map((area) => (
                <li key={area} className="pill">
                  {area}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* B. What I Do */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div className="section-kicker">02 // CAPABILITIES</div>
            <h2 className="section-title">What I Do</h2>
            <p className="section-subtitle">
              From board-level hardware diagnostics to browser-based embedded tooling.
            </p>
          </div>
          <div className="grid-3">
            {SERVICES_GRID.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="card">
                  <div className="card-icon">
                    <Icon size={20} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* C. Featured Tools — Web Flasher */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div className="section-kicker">03 // FEATURED TOOLING</div>
            <h2 className="section-title">GTR Browser Web Flasher</h2>
            <p className="section-subtitle">
              Flash firmware and inspect supported microcontrollers directly from your browser over
              Web Serial—with zero firmware uploads to any remote server.
            </p>
          </div>
          <div className="card" style={{ borderColor: 'var(--border-tech)' }}>
            <div className="grid-2" style={{ alignItems: 'center' }}>
              <div>
                <span className="badge badge-cyan" style={{ marginBottom: '0.85rem' }}>
                  Web Serial API // Client-Side Processing
                </span>
                <h3 style={{ fontSize: '1.35rem', marginBottom: '0.65rem' }}>
                  Direct Bootloader Identification &amp; Multi-BIN Flashing
                </h3>
                <p style={{ marginBottom: '1rem' }}>
                  Connect supported Espressif ESP32-family boards (powered by{' '}
                  <code>esptool-js</code>) or Realtek BW16 (RTL8720DN) targets. Identify chips via
                  bootloader protocol, configure baud rates, validate hex offsets, monitor real
                  serial output, and execute full erase or multi-image flashes locally.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate('/flasher')}
                >
                  <Cpu size={18} />
                  Launch Web Flasher
                  <ArrowRight size={16} />
                </button>
              </div>
              <div className="info-grid">
                <div className="info-item">
                  <div className="info-label">Espressif Family</div>
                  <div className="info-value">ESP32 / S2 / S3 / C2 / C3 / C5 / C6 / H2 / P4</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Realtek Target</div>
                  <div className="info-value">BW16 (RTL8720DN / AmebaD)</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Firmware Privacy</div>
                  <div className="info-value">100% Local Browser Memory</div>
                </div>
                <div className="info-item">
                  <div className="info-label">Supported Browsers</div>
                  <div className="info-value">Desktop Chrome &amp; Edge</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open-Source Hardware & Software Builds */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div className="section-kicker">04 // OPEN-SOURCE BUILDS</div>
            <h2 className="section-title">Featured GitHub Projects</h2>
            <p className="section-subtitle">
              Real-world hardware gadgets, wireless research tools, and embedded firmware released
              open-source on GitHub.
            </p>
          </div>
          <div className="grid-3">
            {siteConfig.featuredProjects.map((project) => (
              <div key={project.name} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
                <div>
                  <span className="badge badge-cyan" style={{ marginBottom: '0.75rem' }}>
                    {project.tag}
                  </span>
                  <h3>{project.name}</h3>
                  <p>{project.description}</p>
                </div>
                <a
                  href={project.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ alignSelf: 'flex-start' }}
                >
                  View on GitHub
                  <ExternalLink size={14} />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* D & E. Content Creator + Open-Source Philosophy */}
      <section className="section">
        <div className="container">
          <div className="grid-2">
            <div className="card">
              <div className="section-kicker">05 // CONTENT CREATOR</div>
              <h3 style={{ fontSize: '1.3rem', marginBottom: '0.6rem' }}>
                Follow Builds, Teardowns &amp; Research
              </h3>
              <p style={{ marginBottom: '1.2rem' }}>
                Watch hardware modifications, microcontroller builds, device repairs, and security
                experiments across official GhosTechRepair channels.
              </p>
              <div className="cta-row">
                {siteConfig.socialLinks.map((social) => (
                  <a
                    key={social.id}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    {renderSocialIcon(social.id)}
                    <span>
                      {social.label} ({social.handle})
                    </span>
                    <ExternalLink size={14} />
                  </a>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="section-kicker">06 // OPEN-SOURCE PHILOSOPHY</div>
              <h3 style={{ fontSize: '1.3rem', marginBottom: '0.6rem' }}>
                Built for Learners, Makers &amp; Defenders
              </h3>
              <p style={{ marginBottom: '1.2rem' }}>
                Open-source projects, reproducible hardware experiments, and transparent engineering
                are core to GhosTechRepair. By sharing tools like the Web Flasher and open hardware
                builds without paywalls, students, makers, and ethical researchers can inspect,
                verify, and build upon real-world implementations safely.
              </p>
              <a
                href={siteConfig.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                Explore All Repositories on GitHub
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* F. Final Call to Action */}
      <section className="section" style={{ borderBottom: 'none' }}>
        <div className="container">
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '2.5rem 1.5rem',
              background:
                'linear-gradient(180deg, rgba(0, 212, 255, 0.06) 0%, rgba(17, 21, 28, 0.95) 100%)',
            }}
          >
            <h2 className="section-title" style={{ marginBottom: '0.6rem' }}>
              Ready to Flash, Repair, or Build?
            </h2>
            <p
              className="section-subtitle"
              style={{ margin: '0 auto 1.5rem', maxWidth: '600px' }}
            >
              Use the browser-based Web Flasher, submit a phone/computer/custom hardware repair
              request, or browse hardware gear in the shop.
            </p>
            <div className="cta-row" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/flasher')}
              >
                Explore the Web Flasher
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/repair')}
              >
                Request a Repair
              </button>
              <a
                href={siteConfig.shopUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-success"
              >
                Visit the Shop
                <ExternalLink size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
