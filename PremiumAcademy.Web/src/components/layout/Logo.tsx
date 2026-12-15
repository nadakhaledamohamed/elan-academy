import { brand, type BrandPart } from '@/assets/brand';
import { cn } from '@/lib/cn';

/**
 * One piece of the logo: the mark (arch, calligraphy and book), the wordmark (TALIAH ACADEMY),
 * or the full stacked logo. Both colourings are in the page and CSS shows the one that suits
 * the surface: the original green and gold on ivory, the ivory and gold version on dark themes
 * and inside any always-dark panel (.on-emerald). Size it by height; width follows, so the
 * artwork is never stretched.
 */
export function BrandImage({ part, className, alt = '' }: { part: BrandPart; className?: string; alt?: string }) {
  const { light, dark } = brand[part];
  return (
    <>
      <img src={light.src} width={light.width} height={light.height} alt={alt} decoding="async" className={cn('brand-light w-auto max-w-none select-none', className)} draggable={false} />
      <img src={dark.src} width={dark.width} height={dark.height} alt={alt} decoding="async" className={cn('brand-dark w-auto max-w-none select-none', className)} draggable={false} />
    </>
  );
}
