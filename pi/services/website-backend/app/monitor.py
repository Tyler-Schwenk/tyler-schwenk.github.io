"""
Each house machine's latest stats, from the monitor agents' reports.

Every machine runs pi/services/monitor-agent/monitor_agent.py, which pushes its storage,
memory, cpu and temperature every 30 s. This keeps the newest report per machine, keyed
by hostname, plus the headline numbers of its last half hour of reports, for the monitor
page's sparklines and the display.

It lives in memory only: it's a live view, not a long-term history. A backend restart
forgets every machine (and its history) until its next report. A machine that stops
reporting stays listed, marked offline, until the backend restarts. This relies on uvicorn
running one worker.
"""

import time
from collections import deque

# agents report every 30 s, so a few missed reports means the machine's down or asleep
DEVICE_ONLINE_WINDOW_S = 120

# how far back the sparklines go
HISTORY_WINDOW_S = 30 * 60
# a report every 30 s fills the window with 60; the spare room covers an agent restarting
# (it reports right away) without dropping the window's oldest end
MAX_HISTORY_SAMPLES = 80

MS_PER_S = 1000


def now_ms() -> int:
    """Wall-clock time in epoch ms."""
    return int(time.time() * MS_PER_S)


def history_sample(report: dict, at_ms: int) -> dict:
    """
    The headline numbers of one report, for the sparklines.

    Args:
        report: A MonitorReport as a dict.
        at_ms: When it came in, epoch ms.

    Returns:
        dict: A MonitorSample. Rates the report doesn't have are None.
    """
    memory = report["memory"]
    network = report.get("network")
    return {
        "t_ms": at_ms,
        "cpu_pct": report["cpu"]["usage_pct"],
        "memory_used_bytes": memory["total_bytes"] - memory["available_bytes"],
        "temperature_c": report.get("temperature_c"),
        "rx_bytes_per_s": network["rx_bytes_per_s"] if network else None,
        "tx_bytes_per_s": network["tx_bytes_per_s"] if network else None,
    }


class MonitorStore:
    """Keeps the newest report from each machine, when it arrived, and its recent history."""

    def __init__(self) -> None:
        """Starts empty: no machine has reported yet."""
        self._reports: dict[str, dict] = {}
        self._reported_ms: dict[str, int] = {}
        self._history: dict[str, deque[dict]] = {}

    def set_report(self, report: dict) -> None:
        """
        Takes in a machine's report, replacing its last one and adding it to its history.

        Args:
            report: A MonitorReport as a dict. Its name is the machine's hostname.
        """
        name = report["name"]
        at_ms = now_ms()
        self._reports[name] = report
        self._reported_ms[name] = at_ms
        history = self._history.setdefault(name, deque(maxlen=MAX_HISTORY_SAMPLES))
        history.append(history_sample(report, at_ms))

    def state(self) -> dict:
        """
        Every machine's newest stats, for the monitor page.

        Returns:
            dict: `{"now_ms", "devices"}`, each device its last report plus `reported_ms`,
                `online` (reported within DEVICE_ONLINE_WINDOW_S) and `history` (its samples
                from the last HISTORY_WINDOW_S, oldest first), in name order.
        """
        current_ms = now_ms()
        online_window_ms = DEVICE_ONLINE_WINDOW_S * MS_PER_S
        history_start_ms = current_ms - HISTORY_WINDOW_S * MS_PER_S
        devices = []
        for name in sorted(self._reports):
            reported_ms = self._reported_ms[name]
            history = [sample for sample in self._history[name] if sample["t_ms"] >= history_start_ms]
            devices.append({
                **self._reports[name],
                "reported_ms": reported_ms,
                "online": current_ms - reported_ms <= online_window_ms,
                "history": history,
            })
        return {"now_ms": current_ms, "devices": devices}


store = MonitorStore()
