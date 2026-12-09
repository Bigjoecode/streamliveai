"""Local WebSocket-to-OBS virtual camera bridge for StreamLive AI Livestream."""
from __future__ import annotations

import asyncio
import json
import os
import secrets
from urllib.parse import parse_qs, urlsplit

import cv2
import numpy as np
import pyvirtualcam
from websockets.asyncio.server import serve

HOST = "127.0.0.1"
PORT = 8765
WIDTH = 1280
HEIGHT = 720
FPS = 30


async def handler(websocket):
    query = parse_qs(urlsplit(websocket.request.path).query)
    origin = websocket.request.headers.get("Origin", "")
    if (urlsplit(websocket.request.path).path != "/live"
            or origin not in ALLOWED_ORIGINS
            or not secrets.compare_digest(query.get("token", [""])[0], PAIRING_CODE)):
        await websocket.close(code=1008, reason="Unknown path")
        return
    camera = None
    try:
        async for message in websocket:
            if isinstance(message, str):
                try:
                    command = json.loads(message)
                except json.JSONDecodeError:
                    continue
                if command.get("type") == "start":
                    try:
                        width = max(320, min(1920, int(command.get("width", WIDTH))))
                        height = max(240, min(1080, int(command.get("height", HEIGHT))))
                        fps = max(10, min(60, int(command.get("fps", FPS))))
                        if camera:
                            camera.close()
                        camera = pyvirtualcam.Camera(width=width, height=height, fps=fps, fmt=pyvirtualcam.PixelFormat.BGR)
                        await websocket.send(json.dumps({"type": "status", "message": f"Virtual camera active: {camera.device}"}))
                    except Exception as exc:
                        await websocket.send(json.dumps({"type": "status", "message": f"Could not open OBS Virtual Camera: {exc}"}))
                elif command.get("type") == "stop":
                    if camera:
                        camera.close()
                        camera = None
            elif camera and isinstance(message, bytes):
                encoded = np.frombuffer(message, dtype=np.uint8)
                frame = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
                if frame is not None:
                    if (frame.shape[1], frame.shape[0]) != (camera.width, camera.height):
                        frame = cv2.resize(frame, (camera.width, camera.height), interpolation=cv2.INTER_AREA)
                    camera.send(frame)
                    camera.sleep_until_next_frame()
    finally:
        if camera:
            camera.close()


async def main():
    global PAIRING_CODE, ALLOWED_ORIGINS
    PAIRING_CODE = secrets.token_hex(32)
    configured_origins = os.environ.get(
        "STREAMLIVE_ALLOWED_ORIGINS",
        os.environ.get(
            "SLEEKAI_ALLOWED_ORIGIN",
            "https://streamliveai.art,http://localhost,http://127.0.0.1,http://localhost:8087,http://127.0.0.1:8087",
        ),
    )
    ALLOWED_ORIGINS = {origin.strip().rstrip("/") for origin in configured_origins.split(",") if origin.strip()}
    print("StreamLive AI Desktop Bridge pairing code (enter this on the livestream page):", flush=True)
    print(PAIRING_CODE, flush=True)
    print("Allowed page origins: " + ", ".join(sorted(ALLOWED_ORIGINS)), flush=True)
    async with serve(handler, HOST, PORT, max_size=2_000_000, max_queue=1, ping_interval=20, ping_timeout=20):
        print(f"StreamLive AI Desktop Bridge listening on ws://{HOST}:{PORT}/live")
        await asyncio.Future()


if __name__ == "__main__":
    PAIRING_CODE = ""
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
