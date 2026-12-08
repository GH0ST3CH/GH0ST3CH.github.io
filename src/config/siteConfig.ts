export interface SocialLink {
  id: 'youtube' | 'instagram' | 'tiktok';
  label: string;
  handle: string;
  url: string;
}

export interface FeaturedProject {
  name: string;
  description: string;
  url: string;
  tag: string;
}

export const siteConfig = {
  brandName: 'GhosTechRepair',
  abbreviation: 'GTR',
  tagline: 'Cybersecurity. Hardware. Open Source. Innovation.',
  description:
    'GhosTechRepair is a technology-focused platform dedicated to cybersecurity, hardware development, electronics repair, and open-source innovation. From experimenting with microcontrollers and developing custom hardware to repairing devices and exploring emerging cybersecurity technologies, this is where technology meets hands-on engineering.',
  logoUrl: 'https://avatars.githubusercontent.com/u/261540092?v=4',
  shopUrl: 'https://makinggk.com/',
  githubUrl: 'https://github.com/GH0ST3CH',
  supportUrl: 'https://buymeacoffee.com/ghostech',
  repairEmail: 'iamghostechrepair@gmail.com',
  socialLinks: [
    {
      id: 'youtube',
      label: 'YouTube',
      handle: '@GhosTechRepair',
      url: 'https://www.youtube.com/@GhosTechRepair',
    },
    {
      id: 'instagram',
      label: 'Instagram',
      handle: '@cyb3rb3ast',
      url: 'https://www.instagram.com/cyb3rb3ast/',
    },
    {
      id: 'tiktok',
      label: 'TikTok',
      handle: '@ghostechrepair',
      url: 'https://www.tiktok.com/@ghostechrepair',
    },
  ] as SocialLink[],
  featuredProjects: [
    {
      name: 'Headless Nick',
      tag: 'ESP32-C5 // Custom PCB',
      description:
        'Dual Seeed Studio XIAO ESP32-C5 hardware build with crossed GPIO GhostLink, MicroSD tray, and 18650 TP4056 power for GhostESP lab testing.',
      url: 'https://github.com/GH0ST3CH/Headless_Nick',
    },
    {
      name: 'BLE-Hound',
      tag: 'Android // BLE Research',
      description:
        'Real-time Android Bluetooth Low Energy scanner classifying trackers, cyber gadgets, and drones with live RSSI proximity and signature matching.',
      url: 'https://github.com/GH0ST3CH/BLE-Hound',
    },
    {
      name: 'Wio-Terminal-TechNet',
      tag: 'RTL8720DN // Dual-Band',
      description:
        'Standalone Wio Terminal firmware featuring 2.4/5 GHz wireless utilities, BLE MAC monitoring, BadUSB payloads, and SD card integration.',
      url: 'https://github.com/GH0ST3CH/Wio-Terminal-TechNet',
    },
  ] as FeaturedProject[],
} as const;
