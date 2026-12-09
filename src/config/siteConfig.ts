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
  tagline: 'Cybersecurity. Hardware. Open Source.',
  description:
    'Where cybersecurity research, hardware modifications, electronics repair, and open-source engineering come together.',
  logoUrl: 'https://avatars.githubusercontent.com/u/261540092?v=4',
  shopUrl: 'https://makinggk.com/',
  githubUsername: 'GH0ST3CH',
  githubUrl: 'https://github.com/GH0ST3CH',
  supportUrl: 'https://buymeacoffee.com/ghostech',
  cashAppUrl: 'https://cash.app/$GH0ST3CH',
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
  fallbackProjects: [
    {
      name: 'Headless_Nick',
      tag: 'C++ / Hardware',
      description:
        'Headless Nick is a GhostESP-compatible gadget for authorized wireless security research, hands-on learning and testing.',
      url: 'https://github.com/GH0ST3CH/Headless_Nick',
    },
    {
      name: 'BLE-Hound',
      tag: 'Kotlin / Android',
      description:
        'An Android app that actively scans and identifies nearby BLE devices like trackers, gadgets, and drones in real time.',
      url: 'https://github.com/GH0ST3CH/BLE-Hound',
    },
    {
      name: 'Wio-Terminal-TechNet',
      tag: 'C / Firmware',
      description:
        'Firmware for the Seeed Studio Wio Terminal with IT, pentesting, and privacy focused functions.',
      url: 'https://github.com/GH0ST3CH/Wio-Terminal-TechNet',
    },
  ] as FeaturedProject[],
} as const;
