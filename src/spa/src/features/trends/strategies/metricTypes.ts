/**
 * Concrete metric type strategies for Trends charts.
 * Add a type here + assign ``typeId`` on metrics — no chart switch explosion.
 */

import type { MetricTypeDef } from "../metricTypes.ts";

export const METRIC_TYPES: MetricTypeDef[] = [
  {
    id: "percent",
    label: "Percent",
    axisSuffix: "%",
    formatValue: (v) => `${v.toFixed(1)}%`,
    formatTick: (v) => String(v),
  },
  {
    id: "count",
    label: "Count",
    axisSuffix: "",
    formatValue: (v) => String(Math.round(v)),
    formatTick: (v) => String(v),
  },
  {
    id: "duration",
    label: "Duration",
    axisSuffix: "ms",
    formatValue: (v) => `${v.toFixed(1)} ms`,
    formatTick: (v) => String(v),
  },
  {
    id: "bytes",
    label: "Bytes",
    axisSuffix: "",
    formatValue: formatBytes,
    formatTick: formatBytesTick,
  },
  {
    id: "rate",
    label: "Rate",
    axisSuffix: "/s",
    formatValue: (v) => `${v.toFixed(2)}/s`,
    formatTick: (v) => String(v),
  },
  {
    id: "uptime",
    label: "Uptime",
    axisSuffix: "",
    formatValue: formatUptime,
    formatTick: formatUptime,
  },
];

function formatBytes(n: number): string {
  const abs = Math.abs(n);
  if (abs < 1024) return `${Math.round(n)} B`;
  if (abs < 1024 ** 2) return `${(n / 1024).toFixed(1)} KiB`;
  if (abs < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MiB`;
  return `${(n / 1024 ** 3).toFixed(2)} GiB`;
}

const TICK_UNITS = ["B", "KiB", "MiB", "GiB", "TiB"] as const;

/** Axis labels must fit the gutter on one line: ``762.9 MiB`` → ``763 MiB``. */
function formatBytesTick(n: number): string {
  let scaled = Math.abs(n);
  let unit = 0;
  while (scaled >= 1024 && unit < TICK_UNITS.length - 1) {
    scaled /= 1024;
    unit += 1;
  }
  const digits = unit > 0 && scaled < 10 && !Number.isInteger(scaled) ? 1 : 0;
  const sign = n < 0 ? "-" : "";
  return `${sign}${scaled.toFixed(digits)} ${TICK_UNITS[unit]}`;
}

function formatUptime(n: number): string {
  if (n < 60) return `${n.toFixed(0)}s`;
  if (n < 3600) return `${(n / 60).toFixed(1)}m`;
  return `${(n / 3600).toFixed(1)}h`;
}
