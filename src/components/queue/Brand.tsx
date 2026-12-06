export function BrandMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="4" y="40" width="40" height="4" className="fill-primary-glow" />
      <rect x="8" y="16" width="12" height="24" className="fill-primary" />
      <rect x="20" y="6" width="14" height="34" className="fill-primary-glow" />
      <rect x="34" y="20" width="10" height="20" className="fill-primary" />
      <rect x="25" y="14" width="4" height="4" className="fill-card" />
      <rect x="12" y="24" width="4" height="4" className="fill-card" />
      <rect x="37" y="27" width="4" height="4" className="fill-card" />
    </svg>
  );
}

export function Brand({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-tight">
        <div className="text-lg font-black text-primary">ח. סבן חומרי בניין</div>
        <div className="text-xs text-muted-foreground">{subtitle ?? "(1994) בע\"מ"}</div>
      </div>
    </div>
  );
}
