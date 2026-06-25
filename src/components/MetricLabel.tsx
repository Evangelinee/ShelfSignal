import { CircleHelp } from "lucide-react";

export function MetricLabel({
  children,
  description,
}: {
  children: string;
  description: string;
}) {
  return (
    <span className="metric-label" title={description}>
      {children}
      <CircleHelp size={13} aria-label={description} />
    </span>
  );
}
