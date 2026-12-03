/**
 * One figure in the ride log's stats row: a small label over a large value. Goes inside
 * a <dl>.
 *
 * @param props.label - What the figure is.
 * @param props.value - The figure.
 * @param props.unit - Optional unit, set smaller after the value.
 * @param props.className - Optional grid placement.
 * @returns The stat.
 */
export function Stat({
  label,
  value,
  unit,
  className = "",
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs text-pac-muted">{label}</dt>
      <dd className="mt-1.5 text-3xl font-medium tracking-tight tabular-nums text-pac-ink">
        {value}
        {unit && <span className="ml-1 text-base font-normal text-pac-faint">{unit}</span>}
      </dd>
    </div>
  );
}
