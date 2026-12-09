function installDesktopOutput(pairingCode) {
  if (window.__streamLiveOutputInstalled) return;
  window.__streamLiveOutputInstalled = true;

  const panel = document.createElement('aside');
  panel.id = 'streamlive-desktop-output';
  panel.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;width:300px;padding:16px;border:1px solid #274374;border-radius:14px;background:rgba(7,19,41,.97);color:#fff;font:14px/1.45 Inter,system-ui,sans-serif;box-shadow:0 14px 48px #0008';
  panel.innerHTML = '<div style="font-weight:700;font-size:15px">StreamLive AI camera</div><div data-state style="margin-top:6px;color:#a7b7d6;font-size:12px">Start a livestream, then connect the virtual camera.</div><button data-connect style="margin-top:12px;border:0;border-radius:8px;padding:10px 12px;background:#3b8bff;color:#071329;font-weight:700;cursor:pointer">Connect virtual camera</button><div style="margin-top:9px;color:#8597b8;font-size:11px">Requires OBS Studio Virtual Camera.</div>';
  document.body.appendChild(panel);

  const state = panel.querySelector('[data-state]');
  const button = panel.querySelector('[data-connect]');
  const output = document.querySelector('#out');
  let socket;
  let timer;
  let sending = false;
  let busy = false;

  function stop() {
    sending = false;
    clearTimeout(timer);
    if (socket && socket.readyState === WebSocket.OPEN) {
      try { socket.send(JSON.stringify({ type: 'stop' })); } catch (_) {}
      socket.close();
    }
    socket = null;
  }

  async function sendFrame(canvas, context) {
    if (!sending || !socket || socket.readyState !== WebSocket.OPEN) return;
    if (output && output.readyState >= 2 && output.videoWidth && !busy && socket.bufferedAmount < 256 * 1024) {
      busy = true;
      context.drawImage(output, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(async (blob) => {
        try {
          if (sending && blob && socket && socket.readyState === WebSocket.OPEN) {
            const data = await blob.arrayBuffer();
            if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 256 * 1024) socket.send(data);
          }
        } finally {
          busy = false;
        }
      }, 'image/jpeg', 0.82);
    }
    timer = setTimeout(() => sendFrame(canvas, context), 1000 / 30);
  }

  async function connect() {
    if (sending) {
      stop();
      button.textContent = 'Connect virtual camera';
      state.textContent = 'Camera output disconnected.';
      return;
    }
    if (!output || !output.srcObject) {
      state.textContent = 'Start a livestream first; transformed video will appear here.';
      return;
    }
    button.disabled = true;
    state.textContent = 'Starting OBS Virtual Camera…';
    socket = new WebSocket(`ws://127.0.0.1:8765/live?token=${encodeURIComponent(pairingCode)}`);
    socket.binaryType = 'arraybuffer';
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Could not find the local camera service.')), 5000);
        socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, { once: true });
        socket.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('Could not connect to the local camera service.')); }, { once: true });
      });
      const ready = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('OBS Virtual Camera did not respond.')), 8000);
        socket.addEventListener('message', (event) => {
          let message;
          try { message = JSON.parse(event.data); } catch (_) { return; }
          if (message.type !== 'status') return;
          clearTimeout(timeout);
          if (message.message.startsWith('Virtual camera active:')) resolve(message.message);
          else reject(new Error(message.message || 'OBS Virtual Camera could not start.'));
        }, { once: true });
      });
      socket.send(JSON.stringify({ type: 'start', width: 1280, height: 720, fps: 30 }));
      state.textContent = await ready;
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext('2d', { alpha: false });
      sending = true;
      button.textContent = 'Disconnect virtual camera';
      state.textContent += ' · Select OBS Virtual Camera in your calling app.';
      sendFrame(canvas, context);
    } catch (error) {
      stop();
      state.textContent = `${error.message} If OBS is open, start Virtual Camera under Controls and retry.`;
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener('click', connect);
  window.addEventListener('beforeunload', stop, { once: true });
}
