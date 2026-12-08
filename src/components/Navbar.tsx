import React, { useState } from 'react';
import {
  Cpu,
  Home,
  Menu,
  ShoppingBag,
  Wrench,
  X,
  ExternalLink,
} from 'lucide-react';
import { Logo } from './Logo';
import { RoutePath, useRouter } from '../router/Router';
import { siteConfig } from '../config/siteConfig';

export const Navbar: React.FC = () => {
  const { path, navigate } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (target: RoutePath) => {
    navigate(target);
    setMobileOpen(false);
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          aria-label="GhosTechRepair Home"
        >
          <Logo />
        </a>

        <nav className="nav-links" aria-label="Primary Navigation">
          <a
            href="/"
            className={`nav-link ${path === '/' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
          >
            <Home size={16} />
            Home
          </a>
          <a
            href="/flasher"
            className={`nav-link ${path === '/flasher' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/flasher');
            }}
          >
            <Cpu size={16} />
            Web Flasher
          </a>
          <a
            href="/repair"
            className={`nav-link ${path === '/repair' ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/repair');
            }}
          >
            <Wrench size={16} />
            Repair &amp; Modifications
          </a>
          <a
            href={siteConfig.shopUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-link nav-shop"
          >
            <ShoppingBag size={16} />
            Shop
            <ExternalLink size={13} />
          </a>
        </nav>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className={`mobile-drawer ${mobileOpen ? 'open' : ''}`}>
        <a
          href="/"
          className={`nav-link ${path === '/' ? 'active' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
        >
          <Home size={16} />
          Home
        </a>
        <a
          href="/flasher"
          className={`nav-link ${path === '/flasher' ? 'active' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            handleNav('/flasher');
          }}
        >
          <Cpu size={16} />
          Web Flasher
        </a>
        <a
          href="/repair"
          className={`nav-link ${path === '/repair' ? 'active' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            handleNav('/repair');
          }}
        >
          <Wrench size={16} />
          Repair &amp; Modifications
        </a>
        <a
          href={siteConfig.shopUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="nav-link nav-shop"
          onClick={() => setMobileOpen(false)}
        >
          <ShoppingBag size={16} />
          Shop
          <ExternalLink size={13} />
        </a>
      </div>
    </header>
  );
};
