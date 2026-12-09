# StreamLive AI Desktop Bridge (Windows)

This OBS bridge receives the already transformed video from StreamLive AI over localhost. The StreamLive AI Desktop Preview bundles this bridge and provides a one-click output panel.

## Requirements

- Windows 10 or 11
- Python 3.10+
- OBS Studio with OBS Virtual Camera available
- `pip install websockets opencv-python numpy pyvirtualcam`

`pyvirtualcam` uses the OBS Virtual Camera backend on Windows. Install OBS first. OBS documents `--startvirtualcam` as a launch option for starting its camera automatically: [OBS launch parameters](https://obsproject.com/kb/launch-parameters/).

## Run

Double-click `Start-StreamLive-Bridge.bat` for setup. It installs the Python packages and starts OBS Virtual Camera automatically when OBS is not already running. If OBS is open, start its Virtual Camera from **Controls → Start Virtual Camera** if needed. The launcher expects the standard OBS install path `C:\Program Files\obs-studio\bin\64bit\obs64.exe`. Or run the bridge manually from this directory:

```powershell
py -m pip install websockets opencv-python numpy pyvirtualcam
py bridge.py
```

Open Livestream in a modern browser and copy the 64-character pairing code from the bridge terminal into **Bridge pairing code**. Click **Check bridge and camera** to verify setup before starting a paid session. Once video is live, select **Connect desktop bridge**. In the target app choose **OBS Virtual Camera**. Keep both the bridge and OBS Virtual Camera running while using the output. The code changes each time the bridge starts.

The bridge listens only on `127.0.0.1:8765`; it accepts JPEG frames only from allowed page origins and with the current random pairing code, then forwards them to OBS Virtual Camera. It does not save or relay frames over the network. The default allowlist includes `https://streamliveai.art` and the project's local development origins. To add another site origin, set `$env:STREAMLIVE_ALLOWED_ORIGINS='https://streamliveai.art,https://your-domain.example'` before running `py bridge.py`.

## Current limits

- This is an OBS-backed bridge, not a direct Windows Media Foundation camera driver. OBS Studio must be installed; its Virtual Camera backend is started when the output connects.
- The browser sends JPEG frames over localhost, adding some CPU use and latency.
- Camera quality, latency, face fidelity, and generation stability depend on the selected AI provider/model and network. This cannot guarantee exact Delulu behavior.
- No native macOS build is included.

## Local verification

The bridge has been exercised in this checkout with Python 3.11, websockets, OpenCV, NumPy, and pyvirtualcam installed. It opened the `OBS Virtual Camera` backend, accepted a paired localhost WebSocket, delivered a generated JPEG frame, and closed an unapproved origin with policy code 1008. This verifies the local bridge protocol and backend send call. It does not verify the browser page's actual AI stream or that OBS/Zoom/Discord displays the frames; those require a live provider session and a target app on the user's desktop.
