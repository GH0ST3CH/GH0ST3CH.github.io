import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Code2,
  ExternalLink,
  Shield,
  Smartphone,
  Video,
  Wrench,
  Zap,
} from 'lucide-react';
import { FeaturedProject, siteConfig } from '../config/siteConfig';
import { useRouter } from '../router/Router';

type HomeTab = 'overview' | 'projects' | 'flasher' | 'socials';

const SERVICES_GRID = [
  {
    icon: Shield,
    title: 'Cybersecurity Research',
    description:
      'Vulnerability analysis, ethical hacking methodologies, and practical security tooling.',
  },
  {
    icon: Zap,
    title: 'Hardware Modifications',
    description:
      'Custom PCB modifications, RF experimentation, and purpose-built electronics.',
  },
  {
    icon: Smartphone,
    title: 'Phone & Computer Repair',
    description:
      'Diagnostics, screen and battery replacements, charging ports, and micro-soldering.',
  },
  {
    icon: Code2,
    title: 'Open-Source Projects',
    description:
      'Community-driven firmware, utilities, and hardware designs shared openly.',
  },
  {
    icon: Cpu,
    title: 'Microcontroller Development',
    description:
      'Firmware engineering for ESP32 variants, Realtek BW16 (RTL8720DN), and embedded targets.',
  },
  {
    icon: Video,
    title: 'Content Creation',
    description:
      'Hardware builds, repair teardowns, and technical walkthroughs.',
  },
];

interface GitHubRepoApi {
  name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  fork: boolean;
  stargazers_count: number;
}

function renderSocialIcon(id: string) {
  if (id === 'youtube') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    );
  }
  if (id === 'tiktok') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  );
}

export const HomePage: React.FC = () => {
  const { navigate } = useRouter();
  const [activeTab, setActiveTab] = useState<HomeTab>('overview');
  const [projects, setProjects] = useState<readonly FeaturedProject[]>(siteConfig.fallbackProjects);
  const [projectsLive, setProjectsLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `https://api.github.com/users/${siteConfig.githubUsername}/repos?sort=pushed&per_page=10`
    )
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('GitHub API error'))))
      .then((repos: GitHubRepoApi[]) => {
        if (cancelled || !Array.isArray(repos)) return;
        const filtered = repos
          .filter(
            (r) =>
              !r.fork &&
              r.name.toLowerCase() !== `${siteConfig.githubUsername.toLowerCase()}.github.io` &&
              r.name.toLowerCase() !== siteConfig.githubUsername.toLowerCase()
          )
          .sort((a, b) => b.stargazers_count - a.stargazers_count)
          .slice(0, 6)
          .map((r) => ({
            name: r.name,
            tag: `${r.language || 'Open Source'}${
              r.stargazers_count > 0 ? ` ★ ${r.stargazers_count}` : ''
            }`,
            description: r.description || 'Open-source project on GitHub.',
            url: r.html_url,
          }));
        if (filtered.length > 0) {
          setProjects(filtered);
          setProjectsLive(true);
        }
      })
      .catch(() => {
        // Keep fallbackProjects if rate-limited
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {/* Compact Hero */}
      <section className="hero" style={{ padding: '2.5rem 0 2rem' }}>
        <div className="container">
          <h1 style={{ marginBottom: '0.5rem' }}>{siteConfig.brandName}</h1>
          <p className="hero-tagline" style={{ marginBottom: '0.75rem' }}>
            {siteConfig.tagline}
          </p>
          <p className="hero-desc" style={{ marginBottom: '1.35rem' }}>
            {siteConfig.description}
          </p>
          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/flasher')}
            >
              <Cpu size={17} />
              Web Flasher
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/repair')}
            >
              <Wrench size={17} />
              Request Repair
            </button>
            <a
              href={siteConfig.shopUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-success"
            >
              Visit Shop
              <ExternalLink size={15} />
            </a>
          </div>
        </div>
      </section>

      {/* Tabbed Showcase (Zero Scroll Clutter) */}
      <section className="section" style={{ padding: '1.75rem 0 3rem', borderBottom: 'none' }}>
        <div className="container">
          <div className="tab-bar" role="tablist" aria-label="Homepage Sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              What I Do
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'projects'}
              className={`tab-btn ${activeTab === 'projects' ? 'active' : ''}`}
              onClick={() => setActiveTab('projects')}
            >
              GitHub Projects
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'flasher'}
              className={`tab-btn ${activeTab === 'flasher' ? 'active' : ''}`}
              onClick={() => setActiveTab('flasher')}
            >
              Web Flasher
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'socials'}
              className={`tab-btn ${activeTab === 'socials' ? 'active' : ''}`}
              onClick={() => setActiveTab('socials')}
            >
              Channels &amp; Open Source
            </button>
          </div>

          {activeTab === 'overview' && (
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
          )}

          {activeTab === 'projects' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1rem',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  {projectsLive
                    ? `Live repositories synced from github.com/${siteConfig.githubUsername}`
                    : `Featured repositories from github.com/${siteConfig.githubUsername}`}
                </span>
                <a
                  href={siteConfig.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  All Repositories
                  <ExternalLink size={14} />
                </a>
              </div>
              <div className="grid-3">
                {projects.map((project) => (
                  <div
                    key={project.name}
                    className="card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '1rem',
                    }}
                  >
                    <div>
                      <span className="badge badge-cyan" style={{ marginBottom: '0.7rem' }}>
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
          )}

          {activeTab === 'flasher' && (
            <div className="card" style={{ borderColor: 'var(--border-tech)' }}>
              <div className="grid-2" style={{ alignItems: 'center' }}>
                <div>
                  <span className="badge badge-cyan" style={{ marginBottom: '0.75rem' }}>
                    Web Serial API // 100% Local Processing
                  </span>
                  <h3 style={{ fontSize: '1.3rem', marginBottom: '0.55rem' }}>
                    Browser-Based Microcontroller Flasher
                  </h3>
                  <p style={{ marginBottom: '1rem' }}>
                    Connect supported Espressif ESP32-family boards (via <code>esptool-js</code>)
                    or Realtek BW16 (RTL8720DN) targets directly in desktop Chrome or Edge.
                    Firmware binaries stay strictly in local browser memory.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigate('/flasher')}
                  >
                    <Cpu size={17} />
                    Open Web Flasher
                    <ArrowRight size={15} />
                  </button>
                </div>
                <div className="info-grid">
                  <div className="info-item">
                    <div className="info-label">Espressif</div>
                    <div className="info-value">ESP32 / S2 / S3 / C2 / C3 / C5 / C6 / H2 / P4</div>
                  </div>
                  <div className="info-item">
                    <div className="info-label">Realtek</div>
                    <div className="info-value">BW16 (RTL8720DN / AmebaD)</div>
                  </div>
                  <div className="info-item">
                    <div className="info-label">Operations</div>
                    <div className="info-value">Multi-BIN Flash, Full Erase, Reset</div>
                  </div>
                  <div className="info-item">
                    <div className="info-label">Browsers</div>
                    <div className="info-value">Desktop Chrome &amp; Edge (HTTPS)</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'socials' && (
            <div className="grid-2">
              <div className="card">
                <h3 style={{ marginBottom: '0.5rem' }}>Social Channels</h3>
                <p style={{ marginBottom: '1.1rem' }}>
                  Follow hardware builds, repairs, and security projects across official
                  GhosTechRepair channels.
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
                <h3 style={{ marginBottom: '0.5rem' }}>Open-Source Philosophy</h3>
                <p style={{ marginBottom: '1.1rem' }}>
                  Open-source projects, hands-on hardware experimentation, and practical education
                  are core to GhosTechRepair—built without paywalls so makers and researchers can
                  inspect, verify, and build safely.
                </p>
                <a
                  href={siteConfig.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  GitHub Profile
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
