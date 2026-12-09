const { app, BrowserWindow, dialog, shell, session } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const APP_URL = 'https://streamliveai.art/livestream';
const APP_ORIGIN = 'https://streamliveai.art';
const OBS_EXE = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'obs-studio', 'bin', '64bit', 'obs64.exe');
let mainWindow;
let bridgeProcess;
let obsProcess;
let pairingCode = '';
let bridgeOutput = '';
let bridgeReadyResolve;

function bridgeExecutable() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'bridge', 'StreamLiveAIBridge.exe');
  return path.join(__dirname, '..', 'desktop-bridge', 'bridge.py');
}

function launchBridge() {
  const env = {
    ...process.env,
    STREAMLIVE_ALLOWED_ORIGINS: [APP_ORIGIN, 'http://localhost', 'http://127.0.0.1', 'http://localhost:8087', 'http://127.0.0.1:8087'].join(','),
  };
  const executable = bridgeExecutable();
  if (app.isPackaged) {
    if (!fs.existsSync(executable)) throw new Error('The local camera output component is missing from this installation.');
    bridgeProcess = spawn(executable, [], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  } else {
    bridgeProcess = spawn('py', ['-3', '-u', executable], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Timed out starting local camera output.'));
    }, 15000);
    bridgeReadyResolve = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      pairingCode = code;
      resolve();
    };
    const collect = (chunk) => {
      bridgeOutput = (bridgeOutput + chunk.toString()).slice(-12000);
      const match = bridgeOutput.match(/\b([a-f0-9]{64})\b/i);
      if (match && bridgeReadyResolve) bridgeReadyResolve(match[1]);
    };
    bridgeProcess.stdout.on('data', collect);
    bridgeProcess.stderr.on('data', (chunk) => { bridgeOutput = (bridgeOutput + chunk.toString()).slice(-12000); });
    bridgeProcess.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    bridgeProcess.once('exit', (code) => {
      if (!settled) {
        clearTimeout(timeout);
        reject(new Error(`Local camera output stopped during startup (${code ?? 'unknown'}).`));
      }
      pairingCode = '';
    });
  });
}

function startObsVirtualCamera() {
  if (!fs.existsSync(OBS_EXE)) return false;
  const { execFile } = require('node:child_process');
  execFile('tasklist', ['/FI', 'IMAGENAME eq obs64.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (error, stdout) => {
    if (error || !/obs64\.exe/i.test(stdout)) {
      obsProcess = spawn(OBS_EXE, ['--startvirtualcam'], { detached: true, stdio: 'ignore', windowsHide: true });
      obsProcess.unref();
      obsProcess = null;
    }
  });
  return true;
}

function allowedAppUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && url.hostname === 'streamliveai.art';
  } catch {
    return false;
  }
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: 'StreamLive AI',
    backgroundColor: '#071329',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!allowedAppUrl(url)) {
      event.preventDefault();
      if (/^https:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  mainWindow.webContents.on('did-finish-load', async () => {
    if (!pairingCode || !mainWindow || mainWindow.isDestroyed()) return;
    try {
      const injector = fs.readFileSync(path.join(__dirname, 'output-overlay.js'), 'utf8');
      await mainWindow.webContents.executeJavaScript(`(() => { ${injector}\ninstallDesktopOutput(${JSON.stringify(pairingCode)}); })()`, true);
    } catch (error) {
      console.error('Could not attach desktop output panel:', error);
    }
  });
  await mainWindow.loadURL(APP_URL);
}

app.whenReady().then(async () => {
  if (process.platform !== 'win32') {
    dialog.showErrorBox('Windows required', 'The StreamLive AI desktop preview is currently available for Windows.');
    app.quit();
    return;
  }

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details.requestingUrl ? new URL(details.requestingUrl).origin : '';
    callback(origin === APP_ORIGIN && ['media', 'display-capture', 'loopback-network', 'local-network', 'local-network-access'].includes(permission));
  });

  try {
    await launchBridge();
  } catch (error) {
    console.error(error, bridgeOutput);
    dialog.showErrorBox('Camera output could not start', `${error.message}\n\nInstall OBS Studio with Virtual Camera enabled, then restart StreamLive AI.`);
    app.quit();
    return;
  }
  const obsAvailable = startObsVirtualCamera();
  await createWindow();
  if (!obsAvailable) {
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      title: 'OBS Studio is required',
      message: 'Install OBS Studio with Virtual Camera to send the livestream to desktop apps.',
      detail: 'The StreamLive AI desktop preview does not install OBS or a Windows camera driver.',
      buttons: ['Download OBS Studio', 'Continue'],
      defaultId: 1,
      cancelId: 1,
    });
    if (result.response === 0) shell.openExternal('https://obsproject.com/download');
  }
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  if (bridgeProcess && !bridgeProcess.killed) bridgeProcess.kill();
  if (obsProcess && !obsProcess.killed) obsProcess.kill();
});
