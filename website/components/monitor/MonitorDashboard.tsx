"use client";

import type { MonitorDevice } from "@/app/monitor/monitorApi";
import { formatDiskBytes, formatPercent, formatRate, orderDevices, storageTotals } from "@/app/monitor/monitorFormat";
import { useMonitor } from "@/components/monitor/useMonitor";
import DeviceOverview from "./DeviceOverview";
import { StorageLegend } from "./MonitorParts";
import styles from "./monitor.module.css";

/**
 * the /monitor page body: house-wide totals, then a card per machine with its
 * headline numbers, details and every disk. polls the backend every 30 s.
 */

/**
 * the headline numbers across every machine.
 * @param props.devices - the machines.
 */
function Summary({ devices }: { devices: MonitorDevice[] }) {
  const totals = storageTotals(devices);
  const online = devices.filter((device) => device.online).length;
  const fill = totals.usableBytes > 0 ? totals.usedBytes / totals.usableBytes : 0;
  const live = devices.filter((device) => device.online && device.network);
  const received = live.reduce((sum, device) => sum + (device.network?.rx_bytes_per_s ?? 0), 0);
  const sent = live.reduce((sum, device) => sum + (device.network?.tx_bytes_per_s ?? 0), 0);
  return (
    <div className={styles.kpis}>
      <div className={styles.tile}>
        <div className={styles.tileLabel}>machines online</div>
        <div className={styles.tileValue}>
          {online} of {devices.length}
        </div>
        <div className={styles.tileSub}>each reports every 30 s</div>
      </div>
      <div className={styles.tile}>
        <div className={styles.tileLabel}>network traffic</div>
        <div className={styles.tileValue}>{formatRate(received + sent)}</div>
        <div className={styles.tileSub}>
          in {formatRate(received)} · out {formatRate(sent)}
        </div>
      </div>
      <div className={styles.tile}>
        <div className={styles.tileLabel}>storage used</div>
        <div className={styles.tileValue}>{formatDiskBytes(totals.usedBytes)}</div>
        <div className={styles.tileSub}>
          of {formatDiskBytes(totals.usableBytes)} usable ({formatPercent(fill)})
        </div>
      </div>
      <div className={styles.tile}>
        <div className={styles.tileLabel}>not in use</div>
        <div className={styles.tileValue}>{formatDiskBytes(totals.idleBytes)}</div>
        <div className={styles.tileSub}>
          unmounted or unallocated, of {formatDiskBytes(totals.diskBytes)} raw
        </div>
      </div>
    </div>
  );
}

/**
 * one machine's card.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock.
 */
function DeviceCard({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  return (
    <section className={styles.card} aria-label={device.name}>
      <DeviceOverview device={device} nowMs={nowMs} />
    </section>
  );
}

/** the whole page body. */
export default function MonitorDashboard() {
  const { state, error } = useMonitor();
  const devices = state ? orderDevices(state.devices) : [];
  return (
    <main className={`${styles.theme} ${styles.page}`}>
      <div className={styles.pageInner}>
        <h1 className={styles.pageTitle}>system monitor</h1>
        <p className={styles.pageIntro}>
          The machines that run the house and this site. Each one reports its own cpu, memory, temperature,
          traffic and storage every 30 seconds; the little graphs are the last half hour.
        </p>
        {error && (
          <p className={styles.notice}>
            {error}. {state ? "showing the last numbers it sent," : ""} it&apos;ll keep trying.
          </p>
        )}
        {state && devices.length === 0 && (
          <p className={styles.notice}>No machines have reported since the backend last started.</p>
        )}
        {state && devices.length > 0 && (
          <>
            <Summary devices={devices} />
            <div className={styles.devices}>
              <StorageLegend />
              {devices.map((device) => (
                <DeviceCard key={device.name} device={device} nowMs={state.now_ms} />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
