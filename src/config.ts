// ============================================================
// EDIT THIS FILE ONLY to rebrand the entire site.
// Every page pulls business identity from here.
// ============================================================

export const BUSINESS = {
  name: 'JSM Commercial Services',
  shortName: 'JSM',
  logo: {
    src: '/images/jsm-commercial-services-logo.png',
    width: 1179,
    height: 563,
    icon: '/favicon-jsm.svg',
    // Vector artwork used on the pages. The PNG above stays for search
    // engines, email and anything else that needs a bitmap.
    vector: '/images/jsm-logo.svg',
    vectorReversed: '/images/jsm-logo-reversed.svg',
  },
  // Preview card shown when a page is shared by email, text or LinkedIn.
  shareImage: { src: '/og-default.jpg', width: 1200, height: 630 },
  legalName: 'JSM Commercial Services LLC',
  website: 'https://jsmcommercialservice.com',
  tagline: 'Commercial Cleaning & Janitorial Services in the Twin Cities Metro',
  phone: '(651) 447-8036',
  phoneE164: '+16514478036',
  phoneHref: 'tel:+16514478036',
  email: 'sales@jsmcommercialservices.com',
  infoEmail: 'info@jsmcommercialservices.com',
  // All JSM quote / walkthrough forms post to the same Cloudflare Worker used
  // by Dakota Valley, which routes submissions to the shared Telegram chat.
  formspreeEndpoint: 'https://dakota-valley-telegram-bridge.dakota-valley-haul-600589.workers.dev/jsm',
  hours: 'Mon–Fri 9am–5pm',
  address: {
    street: '7287 153rd St W #240868',
    city: 'Apple Valley',
    state: 'MN',
    zip: '55124',
  },
  serviceArea: 'Minneapolis–St. Paul metro',
  foundingYear: 2018,
  responsePromise: 'We respond within one business day.',
  schedulingPromise: 'Walkthrough dates and service availability are confirmed with JSM after we review your request.',
  proposalPromise: 'After the walkthrough and agreement on the scope, JSM confirms when your written proposal will be ready.',
  // Social proof numbers remain hidden until verified values from the Google
  // Business Profile and approved client quotes are available.
  showStats: false,
  stats: {
    facilitiesServed: '',
    yearsInBusiness: '',
    rating: '',
    reviewCount: '',
  },
};

// Prefix internal links with the deploy base path (currently '/' on the
// custom domain jsmcommercialservice.com).
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (!path.startsWith('/')) path = '/' + path;
  if (!path.endsWith('/') && !path.includes('.') && !path.includes('#')) path += '/';
  return base + path;
}
