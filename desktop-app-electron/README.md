# StreamLive AI Desktop Preview

This Windows desktop app opens the StreamLive AI livestream in an app window and starts its local output bridge. A one-click panel sends the transformed stream to OBS Virtual Camera so desktop calling apps can select it as a camera.

## Requirements

- Windows 10 or 11 (64-bit)
- OBS Studio with OBS Virtual Camera installed
- StreamLive AI account, internet access, and livestream credits

The bridge executable is bundled in the installer. OBS is a separate prerequisite because the current virtual-camera output uses OBS's camera backend. It does not install a camera driver by itself.

## Development

From the repository root:

```powershell
python -m pip install -r desktop-bridge/requirements.txt
cd desktop-app-electron
npm install
npm start
```

Build the Windows installer after building the bridge executable with PyInstaller:

```powershell
pyinstaller --clean --onefile --name StreamLiveAIBridge --collect-all websockets --collect-all pyvirtualcam --hidden-import websockets.asyncio.server desktop-bridge/bridge.py
New-Item -ItemType Directory -Force desktop-app-electron/release/bridge | Out-Null
Copy-Item dist/StreamLiveAIBridge.exe desktop-app-electron/release/bridge/
Set-Location desktop-app-electron
npm run dist:win
```

The GitHub Actions release workflow performs these steps on a `desktop-v*` tag and publishes the NSIS installer as a GitHub Release asset.

## Current limitations

- OBS Virtual Camera is required. This is not yet a direct Windows Media Foundation camera driver.
- The desktop app hosts the existing web livestream; authentication, provider access, and billing remain online.
- Camera output and performance still need end-to-end validation with OBS and a target app (Zoom, Teams, WhatsApp, etc.) before a stable release.
- This preview is not advertised as feature-identical to Delulu.
- The preview installer is unsigned, so Windows may show a SmartScreen warning.
