"""Monitor reports: old and new agents both fit, and each report lands in the history."""

import pytest
from app import monitor

AGENT_HEADERS = {"X-Monitor-Token": "test-monitor-token"}

GIB = 1024**3

# what an agent from before the extra stats sends
OLD_REPORT = {
    "name": "castpi",
    "model": "Raspberry Pi 3 Model B Plus Rev 1.3",
    "uptime_s": 3600,
    "cpu": {"cores": 4, "usage_pct": 12.5, "load_1m": 0.4, "load_5m": 0.3, "load_15m": 0.2},
    "temperature_c": 51.2,
    "memory": {"total_bytes": GIB, "available_bytes": GIB // 2, "swap_total_bytes": 0, "swap_free_bytes": 0},
    "battery": None,
    "disks": [],
}

NEW_REPORT = {
    **OLD_REPORT,
    "name": "fart-pi",
    "os": "Debian GNU/Linux 12 (bookworm)",
    "kernel": "6.6.51+rpt-rpi-2712",
    "cpu": {**OLD_REPORT["cpu"], "per_core_pct": [10.0, 20.0, 5.0, 15.0]},
    "memory": {**OLD_REPORT["memory"], "cached_bytes": GIB // 4},
    "processes": 212,
    "network": {"rx_bytes_per_s": 1500.0, "tx_bytes_per_s": 300.0},
    "disk_io": {"read_bytes_per_s": 0.0, "write_bytes_per_s": 4096.0},
}


@pytest.fixture(autouse=True)
def empty_store(monkeypatch):
    """Gives each test a monitor with no machines in it."""
    monkeypatch.setattr(monitor, "store", monitor.MonitorStore())
    monkeypatch.setattr("app.routers.monitor.store", monitor.store)


def report(client, body):
    """Pushes one report as an agent and checks it was taken."""
    response = client.put("/monitor/report", json=body, headers=AGENT_HEADERS)
    assert response.status_code == 204, response.text


def test_old_agents_still_report(client):
    report(client, OLD_REPORT)
    device = client.get("/monitor").json()["devices"][0]
    assert device["network"] is None
    assert device["cpu"]["per_core_pct"] is None
    assert device["history"][0]["rx_bytes_per_s"] is None


def test_new_stats_and_history(client):
    report(client, NEW_REPORT)
    report(client, {**NEW_REPORT, "cpu": {**NEW_REPORT["cpu"], "usage_pct": 40.0}})
    device = client.get("/monitor").json()["devices"][0]
    assert device["processes"] == 212
    assert device["disk_io"]["write_bytes_per_s"] == 4096.0
    assert [sample["cpu_pct"] for sample in device["history"]] == [12.5, 40.0]
    assert device["history"][-1]["memory_used_bytes"] == GIB // 2


def test_history_drops_samples_past_the_window(client, monkeypatch):
    start_ms = 1_000_000_000
    monkeypatch.setattr(monitor, "now_ms", lambda: start_ms)
    report(client, NEW_REPORT)
    monkeypatch.setattr(monitor, "now_ms", lambda: start_ms + (monitor.HISTORY_WINDOW_S + 1) * monitor.MS_PER_S)
    report(client, NEW_REPORT)
    history = client.get("/monitor").json()["devices"][0]["history"]
    assert len(history) == 1
