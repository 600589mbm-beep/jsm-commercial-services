import type { ImageMetadata } from 'astro';
import office from '../assets/details/office-carpet.jpg';
import clinic from '../assets/details/clinic-counter.jpg';
import restroom from '../assets/details/restroom-vanity.jpg';
import breakroom from '../assets/details/breakroom-table.jpg';
import lobby from '../assets/details/lobby-floor.jpg';
import retail from '../assets/details/retail-floor.jpg';
import warehouse from '../assets/details/warehouse-scrubber.jpg';
import windows from '../assets/details/entrance-glass.jpg';
import officeHero from '../assets/details/office-carpet-hero.jpg';
import breakroomHero from '../assets/details/breakroom-table-hero.jpg';
import lobbyHero from '../assets/details/lobby-floor-hero.jpg';
import retailHero from '../assets/details/retail-floor-hero.jpg';
import warehouseHero from '../assets/details/warehouse-scrubber-hero.jpg';

// Close-ups cropped from the generated service images in assets/illustrations.
// Faces are left out of frame on purpose: these pictures illustrate the work and
// must not be presented as JSM staff or client sites. The footer carries the
// AI-generated notice for the whole site. Real crew and project photos belong in
// trustEvidence.ts and should replace these as they become available.
export interface ServiceIllustration {
  image: ImageMetadata;
  /** Crop for page headers, with the action kept clear of the panel at lower left. */
  hero?: ImageMetadata;
  title: string;
  alt: string;
}

export type IllustrationKey = 'office' | 'clinic' | 'restroom' | 'breakroom' | 'lobby' | 'retail' | 'warehouse' | 'windows';

export const SERVICE_ILLUSTRATIONS: Record<IllustrationKey, ServiceIllustration> = {
  office: { image: office, hero: officeHero, title: 'Office cleaning', alt: 'Vacuuming the carpet beside a row of office workstations.' },
  clinic: { image: clinic, title: 'Clinic reception cleaning', alt: 'Gloved hands wiping a clinic reception counter with a microfiber cloth.' },
  restroom: { image: restroom, title: 'Restroom cleaning', alt: 'A gloved hand wiping the counter beside a row of commercial restroom sinks.' },
  breakroom: { image: breakroom, hero: breakroomHero, title: 'Breakroom cleaning', alt: 'Gloved hands wiping down an employee breakroom table.' },
  lobby: { image: lobby, hero: lobbyHero, title: 'Lobby and entrance care', alt: 'A flat mop on a polished tile lobby floor beside a wet-floor sign.' },
  retail: { image: retail, hero: retailHero, title: 'Retail floor care', alt: 'Mopping the polished concrete floor of a retail store.' },
  warehouse: { image: warehouse, hero: warehouseHero, title: 'Warehouse floor care', alt: 'A walk-behind floor scrubber working along a warehouse aisle.' },
  windows: { image: windows, title: 'Commercial window cleaning', alt: 'A squeegee clearing water from the glass doors of a commercial entrance.' },
};

export const SERVICE_ILLUSTRATION_KEYS: Record<string, IllustrationKey> = {
  'office-cleaning': 'office',
  'janitorial-services': 'restroom',
  'floor-care': 'lobby',
  'carpet-cleaning': 'office',
  'window-cleaning': 'windows',
  'disinfection-services': 'breakroom',
  'day-porter-services': 'breakroom',
  'medical-office-cleaning': 'clinic',
  'industrial-warehouse-cleaning': 'warehouse',
};
export const INDUSTRY_ILLUSTRATION_KEYS: Record<string, IllustrationKey> = {
  'retail-store-cleaning': 'retail',
  'property-management-cleaning': 'lobby',
};
