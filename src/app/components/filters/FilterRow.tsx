import type { ReactNode } from "react";

/** A label on the left and its controls on the right, as UtoTouren's FilterRow. */
export function FilterRow({
  id,
  label,
  extra,
  children,
}: {
  id: string;
  label: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid grid-cols-1 items-start gap-x-4 gap-y-1.5 sm:grid-cols-[130px_1fr]"
    >
      <div className="flex items-center gap-1.5 sm:pt-1">
        <span id={id} className="text-[13px] font-semibold text-rock-700">
          {label}
        </span>
        {extra}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-1 py-1">{children}</div>
    </div>
  );
}
