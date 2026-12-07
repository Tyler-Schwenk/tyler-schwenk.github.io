import type { MonitorDevice } from "@/app/monitor/monitorApi";
import DeviceStorage from "./DeviceStorage";
import { VitalsDetails, VitalsHero } from "./DeviceVitals";
import { DeviceHeader } from "./MonitorParts";
import styles from "./monitor.module.css";

/**
 * everything about one machine, most important first: its header, the
 * headline numbers big, then the details and its storage. the /monitor page's
 * cards and the display's monitor screen are both this.
 */

/**
 * one machine, top to bottom. an offline machine's numbers are dimmed.
 * @param props.device - the machine.
 * @param props.nowMs - the backend's clock.
 */
export default function DeviceOverview({ device, nowMs }: { device: MonitorDevice; nowMs: number }) {
  return (
    <>
      <DeviceHeader device={device} nowMs={nowMs} />
      <div className={`${styles.overview} ${device.online ? "" : styles.stale}`}>
        <VitalsHero device={device} nowMs={nowMs} />
        <div className={styles.overviewLower}>
          <div>
            <p className={styles.sectionLabel}>details</p>
            <VitalsDetails device={device} />
          </div>
          <div>
            <p className={styles.sectionLabel}>storage</p>
            <DeviceStorage device={device} />
          </div>
        </div>
      </div>
    </>
  );
}
