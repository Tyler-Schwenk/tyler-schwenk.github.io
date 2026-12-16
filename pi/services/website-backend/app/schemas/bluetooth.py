"""Bluetooth speaker schemas."""

from pydantic import BaseModel


class BluetoothDevice(BaseModel):
    """A phone paired with the speakers."""
    address: str
    name: str
    connected: bool


class BluetoothStatus(BaseModel):
    """The speakers' bluetooth: its name, whether phones can pair now, and the paired phones."""
    name: str
    pairing: bool
    pairing_left_s: int
    devices: list[BluetoothDevice]
