// The Taliah Academy logo, cut from the official artwork with a transparent background.
// "light" is the original forest green and gold, for ivory surfaces.
// "dark" swaps the green for warm ivory and lifts the gold, for deep-green surfaces.
import markLight from './mark-light.webp';
import markDark from './mark-dark.webp';
import wordmarkLight from './wordmark-light.webp';
import wordmarkDark from './wordmark-dark.webp';
import logoLight from './logo-light.webp';
import logoDark from './logo-dark.webp';
import compactLight from './logo-compact-light.webp';
import compactDark from './logo-compact-dark.webp';

export const brand = {
  mark: { light: markLight, dark: markDark },
  wordmark: { light: wordmarkLight, dark: wordmarkDark },
  /** Full logo with the tagline line: for large placements only, where that line stays readable. */
  logo: { light: logoLight, dark: logoDark },
  /** Mark above the name, without the tagline line: for small stacked placements such as the footer. */
  compact: { light: compactLight, dark: compactDark },
} as const;
export type BrandPart = keyof typeof brand;
