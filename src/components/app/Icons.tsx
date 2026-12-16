import type { SVGProps } from "react";

/** Stroke icons for the app shell. Decorative: the link or button carries the name. */
function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} aria-hidden="true" className={className}>
      <rect width="28" height="28" rx="7" className="fill-orange-600" />
      <path
        d="M14 6v10M9 11l5 5 5-5M8 21h12"
        stroke="#fff"
        strokeWidth={2.4}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const WellsIcon = () => (
  <Icon>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </Icon>
);

export const TubularsIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="4" rx="2" />
    <rect x="3" y="10" width="18" height="4" rx="2" />
    <rect x="3" y="16" width="18" height="4" rx="2" />
  </Icon>
);

export const TeamIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M17 14c2.3 0 4 1.5 4.6 4" />
  </Icon>
);

export const SignOutIcon = () => (
  <Icon width={18} height={18}>
    <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
  </Icon>
);
