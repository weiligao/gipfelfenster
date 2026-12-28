"use client";

import type { RangeBounds } from "@/lib/tour-search";

/**
 * A from–to slider: two native range inputs on one track, so each handle works with
 * the keyboard and screen readers like any slider. The handles can't cross. A handle at
 * the track's end leaves that side open.
 */

const THUMB =
  "pointer-events-none absolute inset-x-0 top-0 h-6 w-full appearance-none bg-transparent " +
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-surface [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:shadow " +
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-accent " +
  "focus-visible:outline-none [&:focus-visible::-webkit-slider-thumb]:outline-2 [&:focus-visible::-webkit-slider-thumb]:outline-offset-2 [&:focus-visible::-webkit-slider-thumb]:outline-glacier-600 [&:focus-visible::-moz-range-thumb]:outline-2 [&:focus-visible::-moz-range-thumb]:outline-offset-2 [&:focus-visible::-moz-range-thumb]:outline-glacier-600";

export function RangeField({
  names,
  labels,
  bounds,
  value,
  onChange,
  format,
  summary,
  marks,
}: {
  names: { min: string; max: string };
  labels: { min: string; max: string };
  bounds: RangeBounds;
  value: { min: number; max: number };
  onChange: (value: { min: number; max: number }) => void;
  format: (value: number) => string;
  /** The chosen range in words, e.g. "4 h – 8 h" or "Beliebig". */
  summary: string;
  /** What stands below each step, for a slider with few; the values are read out by `format`. */
  marks?: readonly string[];
}) {
  const percent = (n: number) => ((n - bounds.min) / (bounds.max - bounds.min)) * 100;
  return (
    <div className="flex w-full max-w-sm flex-col gap-1">
      <span className="text-sm text-rock-800 tabular-nums">{summary}</span>
      <div className="relative h-6">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-rock-200"
        />
        <div
          aria-hidden="true"
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent"
          style={{ left: `${percent(value.min)}%`, right: `${100 - percent(value.max)}%` }}
        />
        <input
          type="range"
          name={names.min}
          aria-label={labels.min}
          aria-valuetext={format(value.min)}
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={value.min}
          onChange={(event) => onChange({ min: Math.min(Number(event.target.value), value.max), max: value.max })}
          // With both at the top, this handle is the only one that can move.
          className={`${THUMB} ${value.min === bounds.max ? "z-10" : ""}`}
        />
        <input
          type="range"
          name={names.max}
          aria-label={labels.max}
          aria-valuetext={format(value.max)}
          min={bounds.min}
          max={bounds.max}
          step={bounds.step}
          value={value.max}
          onChange={(event) => onChange({ min: value.min, max: Math.max(Number(event.target.value), value.min) })}
          className={THUMB}
        />
      </div>
      {marks && (
        // Half a handle in from both sides, as a handle's center doesn't reach the track's ends.
        <div aria-hidden="true" className="relative mx-2.5 h-4 text-xs text-rock-600">
          {marks.map((mark, i) => (
            <span
              key={mark}
              className="absolute -translate-x-1/2"
              style={{ left: `${percent(bounds.min + i * bounds.step)}%` }}
            >
              {mark}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
