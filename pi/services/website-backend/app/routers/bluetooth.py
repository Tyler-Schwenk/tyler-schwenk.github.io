"""
Bluetooth router -- pairing phones with the big speakers from the admin page.

See app/bt_speaker.py and pi/docs/services/bt-speaker.md.
"""

from app.bt_speaker import BtSpeakerError, call_bt_speaker
from app.dependencies import require_admin
from app.schemas import BluetoothStatus
from fastapi import APIRouter, Depends, HTTPException, Path, status

router = APIRouter(prefix="/bluetooth", tags=["Bluetooth Speaker"], dependencies=[Depends(require_admin)])

MAC_PATTERN = r"^[0-9A-F]{2}(:[0-9A-F]{2}){5}$"


async def _call(method: str, route: str) -> dict:
    """
    Calls the bt speaker, turning a failure into a 503 with its message.

    Args:
        method: HTTP method.
        route: Path on the service.

    Returns:
        dict: Its status answer.
    """
    try:
        return await call_bt_speaker(method, route)
    except BtSpeakerError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.get("/status", response_model=BluetoothStatus)
async def get_status() -> dict:
    """The pairing window and the paired phones. Admin only."""
    return await _call("GET", "/status")


@router.post("/pairing", response_model=BluetoothStatus)
async def start_pairing() -> dict:
    """Lets phones find the speakers and pair for two minutes. Admin only."""
    return await _call("POST", "/pairing/start")


@router.delete("/pairing", response_model=BluetoothStatus)
async def stop_pairing() -> dict:
    """Hides the speakers again. Admin only."""
    return await _call("POST", "/pairing/stop")


@router.post("/devices/{address}/disconnect", response_model=BluetoothStatus)
async def disconnect(address: str = Path(pattern=MAC_PATTERN)) -> dict:
    """Drops a phone's connection; it stays paired. Admin only."""
    return await _call("POST", f"/devices/{address}/disconnect")


@router.delete("/devices/{address}", response_model=BluetoothStatus)
async def forget(address: str = Path(pattern=MAC_PATTERN)) -> dict:
    """Unpairs a phone. Admin only."""
    return await _call("DELETE", f"/devices/{address}")
