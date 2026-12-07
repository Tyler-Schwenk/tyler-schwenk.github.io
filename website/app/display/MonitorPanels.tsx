"use client";

import type { ReactNode } from "react";
import type { MonitorDevice, MonitorState } from "@/app/monitor/monitorApi";
import { formatDiskBytes, orderDevices, storageTotals } from "@/app/monitor/monitorFormat";
import DeviceOverview from "@/components/monitor/DeviceOverview";
import { VitalsHero } from "@/components/monitor/DeviceVitals";
import { DeviceHeader, StorageLegend } from "@/components/monitor/MonitorParts";
import styles from "@/components/monitor/monitor.module.css";
import { useMonitor } from "@/components/monitor/useMonitor";

/**
 * Display panels for the system monitor slot: every machine in full on the
 * monitor (below), the same as its card on /monitor, and just the headline
 * numbers, bigger, on the laptop screen (on top). Both use the /monitor page's
 * components, scaled up by one font size each, always dark.
 * Each polls the backend itself, like the other panels.
 */

// everything in the monitor's components is in em, so these size the whole panel.
// the monitor is 2560 px wide for three machines in full; the laptop's 2256 px only
// shows the headline numbers, so it goes bigger, while still clearing the blocked bottom strip
const OVERVIEW_FONT_SIZE_PX = 22;
const HEADLINE_FONT_SIZE_PX = 26;

/**
 * The panel frame: full screen, dark, title line, then the machines as columns.
 * Says so in place of the columns while nothing's come back yet.
 * @param props.title - The title line.
 * @param props.state - The latest stats, null before the first load.
 * @param props.error - The last fetch error, if any.
 * @param props.fontSizePx - Scales the whole panel.
 * @param props.short - Keep clear of the laptop screen's partly blocked bottom.
 * @param props.className - Extra class on the panel, for its own layout.
 * @param props.extra - Anything after the title (totals, the legend).
 * @param props.renderDevice - One machine's column.
 */
function MonitorPanelFrame({
  title,
  state,
  error,
  fontSizePx,
  short = false,
  className = "",
  extra,
  renderDevice,
}: {
  title: string;
  state: MonitorState | null;
  error: string | null;
  fontSizePx: number;
  short?: boolean;
  className?: string;
  extra?: ReactNode;
  renderDevice: (device: MonitorDevice, nowMs: number) => ReactNode;
}) {
  const devices = state ? orderDevices(state.devices) : [];
  const waiting = error ?? "waiting for the machines to report";
  return (
    <div
      className={`${styles.theme} ${styles.dark} ${styles.panel} ${short ? styles.panelShort : ""} ${className}`}
      style={{ fontSize: `${fontSizePx}px` }}
    >
      <div className={styles.panelTop}>
        <h1 className={styles.panelTitle}>{title}</h1>
        {extra}
      </div>
      {!state || devices.length === 0 ? (
        <p className={styles.muted}>{waiting}</p>
      ) : (
        <div className={styles.panelColumns}>
          {devices.map((device) => (
            <section key={device.name} className={styles.card}>
              {renderDevice(device, state.now_ms)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** The monitor (primary, below): every machine in full, headline numbers first. */
export function MonitorOverviewPanel() {
  const { state, error } = useMonitor();
  const totals = state ? storageTotals(state.devices) : null;
  const extra = totals && (
    <>
      <span className={styles.muted}>
        {formatDiskBytes(totals.usedBytes)} used of {formatDiskBytes(totals.usableBytes)},{" "}
        {formatDiskBytes(totals.idleBytes)} not in use
      </span>
      <span className={styles.panelTopEnd}>
        <StorageLegend />
      </span>
    </>
  );
  return (
    <MonitorPanelFrame
      title="system monitor"
      state={state}
      error={error}
      fontSizePx={OVERVIEW_FONT_SIZE_PX}
      extra={extra}
      renderDevice={(device, nowMs) => <DeviceOverview device={device} nowMs={nowMs} />}
    />
  );
}

/** The laptop screen (secondary, on top): each machine's cpu, memory and temperature, big. */
export function MonitorHeadlinePanel() {
  const { state, error } = useMonitor();
  return (
    <MonitorPanelFrame
      title="right now"
      state={state}
      error={error}
      fontSizePx={HEADLINE_FONT_SIZE_PX}
      short
      className={styles.panelHeadlines}
      renderDevice={(device, nowMs) => (
        <>
          <DeviceHeader device={device} nowMs={nowMs} showRole={false} />
          <div className={`${styles.panelDeviceBody} ${device.online ? "" : styles.stale}`}>
            <VitalsHero device={device} nowMs={nowMs} />
          </div>
        </>
      )}
    />
  );
}
