/** Product mark: three repo planks of uneven height with the shortest-plank waterline. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1F2329" />
      <rect x="7" y="12" width="4" height="13" rx="1.5" fill="#3370FF" />
      <rect x="14" y="8" width="4" height="17" rx="1.5" fill="#FFFFFF" />
      <rect x="21" y="15" width="4" height="10" rx="1.5" fill="#2EA44F" />
      <rect x="5" y="14.5" width="22" height="1.5" rx="0.75" fill="#F2A50C" />
    </svg>
  );
}
