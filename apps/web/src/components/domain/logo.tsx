/**
 * Product mark: three repo planks of uneven height with the shortest-plank waterline.
 * Fills are theme tokens, so the tile lifts off the Obsidian rail instead of sinking into it.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-tile-1" />
      <rect x="7" y="12" width="4" height="13" rx="1.5" className="fill-brand" />
      <rect x="14" y="8" width="4" height="17" rx="1.5" className="fill-white" />
      <rect x="21" y="15" width="4" height="10" rx="1.5" className="fill-st-rel" />
      <rect x="5" y="14.5" width="22" height="1.5" rx="0.75" className="fill-st-test" />
    </svg>
  );
}
