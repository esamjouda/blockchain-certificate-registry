/**
 * The five glyphs the product needs, hand-drawn as inline SVG paths.
 *
 * Not an icon library: every dependency must be defensible in a viva, and five
 * 24×24 stroke paths do not justify one. Icons are always decorative here —
 * they pair with a visible word (accessibility rule: never colour or shape
 * alone), so they are aria-hidden.
 */

const PATHS = {
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  cross: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2.5" />
    </>
  ),
  question: (
    <>
      <path d="M9 9.2a3 3 0 1 1 4.2 3.1c-.9.5-1.2 1-1.2 2.2" />
      <path d="M12 17.6v.2" />
    </>
  ),
  slash: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6.5 17.5l11-11" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 2.6v5.6c0 4.6-3 7.7-7 9.8-4-2.1-7-5.2-7-9.8V5.6z" />
      <path d="M8.8 12l2.2 2.2 4.2-4.4" />
    </>
  ),
};

export default function Icon({ name, size = 20 }) {
  const path = PATHS[name];
  if (!path) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  );
}
