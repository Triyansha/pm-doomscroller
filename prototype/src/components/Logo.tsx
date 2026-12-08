import { useState } from 'react';
import { companyBySlug } from '../data/companies';

// Company mark: an SVG from the local logo corpus (Simple Icons / svgl), rendered as a mask so it
// takes the theme's ink colour. Falls back to a monogram when no mark exists.
export function Logo({ slug, size = 20, className = '' }: { slug: string; size?: number; className?: string }) {
  const c = companyBySlug(slug);
  const [failed, setFailed] = useState(false);
  const name = c?.name || slug;
  if (!c?.logo || failed) {
    return (
      <span className={`logo logo-mono ${className}`} style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden="true">
        {name.slice(0, 1)}
      </span>
    );
  }
  return (
    <span className={`logo ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {/* hidden probe detects a missing file and switches to the monogram */}
      <img src={c.logo} alt="" width={0} height={0} style={{ display: 'none' }} onError={() => setFailed(true)} />
      <span className="logo-mask" style={{ WebkitMaskImage: `url(${c.logo})`, maskImage: `url(${c.logo})` }} />
    </span>
  );
}

export function CompanyChip({ slug, onOpen, size = 18 }: { slug: string; onOpen: (slug: string) => void; size?: number }) {
  const c = companyBySlug(slug);
  const name = c?.name || slug;
  return (
    <button className="chip company-chip" onClick={() => onOpen(slug)} aria-label={`Open ${name}: its own posts and coverage that mentions it`}>
      <Logo slug={slug} size={size} />
      <span>{name}</span>
    </button>
  );
}
