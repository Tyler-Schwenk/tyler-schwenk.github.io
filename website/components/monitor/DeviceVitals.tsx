import type { ReactNode } from "react";
import type { MonitorDevice } from "@/app/monitor/monitorApi";
import {
  fillSeverity,
  formatMemoryBytes,
  formatPercent,
  formatRate,
  formatUptime,
  loadSeverity,
  memoryFill,
  temperatureSeverity,
  TEMPERATURE_SCALE_C,
  type Severity,
} from "@/app/monitor/monitorFormat";
import { Meter, SeverityTag } from "./MonitorParts";
import Sparkline, { type SparkPoint } from "./Sparkline";
import styles from "./monitor.module.css";

/**
 * one machine's vitals, in two weights: the headline numbers (cpu, memory and
 * temperature, big, each with its last half hour), and the details under them
 * (load averages, traffic, processes, swap, cache, uptime, battery, os) in
 * small print.
 */

const NOT_AVAILABLE = "n/a";
const PERCENT_SCALE = { min: 0, max: 100 };

/**
 * one headline number: label, big value, a line under it, and its sparkline.
 * @param props.label - what it is.
 * @param props.value - the number, formatted.
 * @param props.sub - a line of context under it.
 * @param props.tag - a severity tag, if it needs one.
 * @param props.children - the sparkline and anything else under it.
 */
function HeroStat({ label, value, sub, tag, children }: { label: string; value: string; sub: ReactNode; tag?: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.hero}>
      <div className={styles.tileLabel}>{label}</div>
      <div className={styles.heroValue}>
        {value} {tag}
      </div>
      <div className={styles.tileSub}>{sub}</div>
      {children}
    </div>
  );
}

/**
 * each core's usage as a thin bar, so one maxed-out core shows even when the average is low.
 * @param props.cores - each core's percent.
 */
function CoreBars({ cores }: { cores: number[] }) {
  return (
    <div className={styles.cores} aria-label="usage per core" role="img">
      {cores.map((pct, i) => (
        <div key={i} className={styles.core} title={`core ${i}: ${Math.round(pct)}%`}>
          <div className={styles.coreFill} style={{ height: `${Math.min(100, pct)}%` }} />
        </div>
      ))}
    </div>
  );
}

/**
 * one series out of a machine's history.
 * @param device - the machine.
 * @param pick - which number of each sample.
 * @returns its points, oldest first.
 */
function series(device: MonitorDevice, pick: (sample: NonNullable<MonitorDevice["history"]>[number]) => number | null): SparkPoint[] {
  return (device.history ?? []).map((sample) => ({ tMs: sample.t_ms, value: pick(sample) }));
}

/**
 * cpu usage, the load in context, each core, and the last half hour.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock.
 */
function CpuStat({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  const { cpu } = device;
  const severity: Severity = cpu.usage_pct === null ? "ok" : fillSeverity(cpu.usage_pct / 100);
  const load = loadSeverity(cpu.load_1m, cpu.cores);
  return (
    <HeroStat
      label="cpu"
      value={cpu.usage_pct === null ? NOT_AVAILABLE : `${Math.round(cpu.usage_pct)}%`}
      tag={<SeverityTag severity={severity} warning="busy" critical="maxed out" />}
      sub={
        <>
          load {cpu.load_1m.toFixed(2)} on {cpu.cores} cores <SeverityTag severity={load} warning="queueing" critical="overloaded" />
        </>
      }
    >
      <Sparkline
        points={series(device, (sample) => sample.cpu_pct)}
        nowMs={nowMs}
        {...PERCENT_SCALE}
        severity={severity}
        format={(value) => `${Math.round(value)}%`}
        label="cpu usage"
      />
      {cpu.per_core_pct && <CoreBars cores={cpu.per_core_pct} />}
    </HeroStat>
  );
}

/**
 * ram in use, as a meter, and the last half hour.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock.
 */
function MemoryStat({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  const { total_bytes, available_bytes } = device.memory;
  const fill = memoryFill(device);
  const severity = fillSeverity(fill);
  return (
    <HeroStat
      label="memory"
      value={formatPercent(fill)}
      tag={<SeverityTag severity={severity} warning="running low" critical="almost out" />}
      sub={`${formatMemoryBytes(total_bytes - available_bytes)} of ${formatMemoryBytes(total_bytes)}`}
    >
      <Sparkline
        points={series(device, (sample) => sample.memory_used_bytes)}
        nowMs={nowMs}
        min={0}
        max={total_bytes}
        severity={severity}
        format={(value) => formatMemoryBytes(value)}
        label="memory in use"
      />
      <Meter fraction={fill} severity={severity} label="memory in use" />
    </HeroStat>
  );
}

/**
 * the cpu temperature and the last half hour, flagged when it's getting hot.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock.
 */
function TemperatureStat({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  const celsius = device.temperature_c;
  if (celsius === null) return <HeroStat label="cpu temp" value={NOT_AVAILABLE} sub="no sensor" />;
  const severity = temperatureSeverity(celsius);
  return (
    <HeroStat
      label="cpu temp"
      value={`${Math.round(celsius)}°C`}
      tag={<SeverityTag severity={severity} warning="running warm" critical="hot, may throttle" />}
      sub="cpu package"
    >
      <Sparkline
        points={series(device, (sample) => sample.temperature_c)}
        nowMs={nowMs}
        {...TEMPERATURE_SCALE_C}
        severity={severity}
        format={(value) => `${Math.round(value)}°C`}
        label="cpu temperature"
      />
    </HeroStat>
  );
}

/**
 * the headline numbers: cpu, memory and temperature, big, with their last half hour.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock, the sparklines' right edge.
 */
export function VitalsHero({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  return (
    <div className={styles.heroes}>
      <CpuStat device={device} nowMs={nowMs} />
      <MemoryStat device={device} nowMs={nowMs} />
      <TemperatureStat device={device} nowMs={nowMs} />
    </div>
  );
}

/**
 * a battery's charge in words.
 * @param percent - the charge, null if the kernel doesn't say.
 * @returns like "87%".
 */
function batteryCharge(percent: number | null): string {
  return percent === null ? NOT_AVAILABLE : `${percent}%`;
}

/**
 * the small-print rows, each one only when the agent sent it. the battery's
 * kernel status word isn't used: displaytop says "Discharging" at 100% on the charger.
 * @param device - the machine.
 * @returns [label, value] pairs, in reading order.
 */
function detailRows(device: MonitorDevice): [string, string][] {
  const { cpu, memory, network, disk_io: diskIo, battery } = device;
  const swapUsed = memory.swap_total_bytes - memory.swap_free_bytes;
  const rows: [string, string | null][] = [
    ["load avg", `${cpu.load_1m.toFixed(2)} · ${cpu.load_5m.toFixed(2)} · ${cpu.load_15m.toFixed(2)}`],
    ["network", network ? `in ${formatRate(network.rx_bytes_per_s)} · out ${formatRate(network.tx_bytes_per_s)}` : null],
    ["disk i/o", diskIo ? `read ${formatRate(diskIo.read_bytes_per_s)} · write ${formatRate(diskIo.write_bytes_per_s)}` : null],
    ["processes", device.processes == null ? null : String(device.processes)],
    ["swap", memory.swap_total_bytes > 0 ? `${formatMemoryBytes(swapUsed)} of ${formatMemoryBytes(memory.swap_total_bytes)}` : null],
    ["cache", memory.cached_bytes == null ? null : formatMemoryBytes(memory.cached_bytes)],
    ["up for", formatUptime(device.uptime_s)],
    ["battery", battery ? `${batteryCharge(battery.percent)}, ${battery.on_power ? "plugged in" : "on battery"}` : null],
    ["os", device.os ?? null],
    ["kernel", device.kernel ?? null],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null);
}

/**
 * the details: everything worth knowing that isn't a headline, in small print.
 * @param props.device - the machine.
 */
export function VitalsDetails({ device }: { device: MonitorDevice }) {
  return (
    <dl className={styles.details}>
      {detailRows(device).map(([label, value]) => (
        <div key={label} className={styles.detail}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
