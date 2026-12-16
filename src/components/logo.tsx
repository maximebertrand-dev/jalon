import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <defs>
        <linearGradient id="jalon-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.62 0.19 255)" />
          <stop offset="1" stopColor="oklch(0.55 0.22 285)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#jalon-g)" />
      {/* A flag on a milestone post */}
      <path d="M11 25V7" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11 8h10l-2.5 3.5L21 15H11" fill="white" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className="text-[17px]">Jalon</span>
    </span>
  );
}
