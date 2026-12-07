"""House machine monitor schemas."""

from typing import Literal

from pydantic import BaseModel, Field

# Monitor Schemas
# limits only keep a broken report from being huge. the house has a handful of machines
MAX_MONITOR_NAME_LENGTH = 64


MAX_MONITOR_TEXT_LENGTH = 128


MAX_MONITOR_DISKS = 16


MAX_MONITOR_VOLUMES = 32


# the pi 5 has 4 cores and displaytop 8; this just keeps a broken report small
MAX_MONITOR_CORES = 256


MonitorVolumeKind = Literal["filesystem", "swap", "unmounted", "unallocated", "unpartitioned"]


class MonitorVolume(BaseModel):
    """
    One part of a disk. used/available are only set for a mounted filesystem, and only
    when the agent could read them; they don't add up to size_bytes (ext4 keeps ~5% back).
    For unallocated/unpartitioned space, name is what the space is inside of.
    """
    name: str = Field(..., max_length=MAX_MONITOR_TEXT_LENGTH)
    kind: MonitorVolumeKind
    size_bytes: int = Field(..., ge=0)
    fstype: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    mount: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    used_bytes: int | None = Field(default=None, ge=0)
    available_bytes: int | None = Field(default=None, ge=0)


class MonitorDisk(BaseModel):
    """One physical disk and everything on it, in partition order."""
    name: str = Field(..., max_length=MAX_MONITOR_TEXT_LENGTH)
    model: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    transport: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    size_bytes: int = Field(..., ge=0)
    volumes: list[MonitorVolume] = Field(..., max_length=MAX_MONITOR_VOLUMES)


class MonitorCpu(BaseModel):
    """
    Cpu load. usage_pct and per_core_pct are over the agent's last report interval, null on
    its first report (and per_core_pct is null from agents too old to send it).
    """
    cores: int = Field(..., ge=1)
    usage_pct: float | None = Field(default=None, ge=0, le=100)
    per_core_pct: list[float] | None = Field(default=None, max_length=MAX_MONITOR_CORES)
    load_1m: float = Field(..., ge=0)
    load_5m: float = Field(..., ge=0)
    load_15m: float = Field(..., ge=0)


class MonitorMemory(BaseModel):
    """Ram and swap. available counts reclaimable cache, so it's the real "free"."""
    total_bytes: int = Field(..., ge=0)
    available_bytes: int = Field(..., ge=0)
    swap_total_bytes: int = Field(..., ge=0)
    swap_free_bytes: int = Field(..., ge=0)
    # page cache and buffers: counted as available, but nice to see how much there is
    cached_bytes: int | None = Field(default=None, ge=0)


class MonitorBattery(BaseModel):
    """A laptop's battery. status is the kernel's word for it, like "Charging" or "Full"."""
    percent: int | None = Field(default=None, ge=0, le=100)
    status: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    on_power: bool


class MonitorNetwork(BaseModel):
    """Traffic over the machine's physical interfaces (not lo, docker or tailscale), per second."""
    rx_bytes_per_s: float = Field(..., ge=0)
    tx_bytes_per_s: float = Field(..., ge=0)


class MonitorDiskIo(BaseModel):
    """Reads and writes across the machine's physical disks, per second."""
    read_bytes_per_s: float = Field(..., ge=0)
    write_bytes_per_s: float = Field(..., ge=0)


class MonitorReport(BaseModel):
    """
    What a monitor agent pushes every 30 s. name is the machine's hostname.

    network and disk_io are rates over the agent's last interval, so they're null on its
    first report. They, processes, os and kernel are also null from agents older than them.
    """
    name: str = Field(..., min_length=1, max_length=MAX_MONITOR_NAME_LENGTH)
    model: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    os: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    kernel: str | None = Field(default=None, max_length=MAX_MONITOR_TEXT_LENGTH)
    uptime_s: int = Field(..., ge=0)
    cpu: MonitorCpu
    temperature_c: float | None = None
    memory: MonitorMemory
    processes: int | None = Field(default=None, ge=0)
    network: MonitorNetwork | None = None
    disk_io: MonitorDiskIo | None = None
    battery: MonitorBattery | None = None
    disks: list[MonitorDisk] = Field(..., max_length=MAX_MONITOR_DISKS)


class MonitorSample(BaseModel):
    """One past report's headline numbers, for the page's sparklines. Nulls are gaps."""
    t_ms: int
    cpu_pct: float | None
    memory_used_bytes: int
    temperature_c: float | None
    rx_bytes_per_s: float | None
    tx_bytes_per_s: float | None


class MonitorDevice(MonitorReport):
    """
    One machine on the monitor page: its last report, when that came in, whether that's
    recent enough to count as online, and its recent history (oldest first). Stats from an
    offline machine are stale.
    """
    online: bool
    reported_ms: int
    history: list[MonitorSample]


class MonitorState(BaseModel):
    """Every machine that's reported since the backend started, in name order."""
    now_ms: int
    devices: list[MonitorDevice]
