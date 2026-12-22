import { cn } from "@/lib/utils";

export function Stat({
  label,
  value,
  detail,
  className,
}: {
  label: string;
  value: string;
  detail?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[8px] border bg-card p-4 text-left",
        className
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
        {value}
      </p>
      {detail ? (
        <p className="mt-1 truncate text-xs text-muted-foreground tabular-nums">
          {detail}
        </p>
      ) : null}
    </div>
  );
}
