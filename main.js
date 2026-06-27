const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const adb = require('@devicefarmer/adbkit');

const client = adb.createClient();
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#202020',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#1e1e1e',
      symbolColor: '#ffffff',
      height: 36
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Open DevTools automatically during development
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* ========== Helpers ========== */

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getFileIcon(name) {
  const ext = path.extname(name).toLowerCase();
  const map = {
    '.jpg': '🖼️', '.jpeg': '🖼️', '.png': '🖼️', '.gif': '🖼️',
    '.mp4': '🎬', '.mov': '🎬', '.mkv': '🎬', '.avi': '🎬',
    '.mp3': '🎵', '.wav': '🎵', '.flac': '🎵',
    '.pdf': '📕', '.doc': '📝', '.docx': '📝', '.txt': '📝',
    '.zip': '📦', '.rar': '📦', '.7z': '📦',
    '.exe': '⚙️', '.msi': '⚙️', '.js': '📜', '.html': '🌐', '.css': '🎨'
  };
  return map[ext] || '💾';
}

/* ========== IPC ========== */

ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('list-files', async (event, dirPath) => {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const files = entries.map(entry => {
    const fullPath = path.join(dirPath, entry.name);
    let size = '--';
    let mtime = '--';
    try {
      const stat = fs.statSync(fullPath);
      if (stat.isFile()) size = formatBytes(stat.size);
      mtime = new Date(stat.mtime).toISOString().split('T')[0];
    } catch (e) {}
    return {
      name: entry.name,
      path: fullPath,
      type: entry.isDirectory() ? 'folder' : 'file',
      size,
      date: mtime,
      icon: entry.isDirectory() ? '📁' : getFileIcon(entry.name)
    };
  });
  return files.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name);
    return a.type === 'folder' ? -1 : 1;
  });
});

ipcMain.handle('get-special-path', async (event, name) => {
  if (name === 'downloads') return app.getPath('downloads');
  if (name === 'documents') return app.getPath('documents');
  if (name === 'desktop') return app.getPath('desktop');
  return '';
});

ipcMain.handle('open-folder', async (event, folderPath) => {
  await shell.openPath(folderPath);
});

/* ----- ADB ----- */

ipcMain.handle('adb-list-devices', async () => {
  try {
    const devices = await client.listDevices();
    return devices.map(d => ({ id: d.id, type: d.type }));
  } catch (e) {
    console.error('ADB list error:', e);
    return [];
  }
});

ipcMain.handle('adb-shell-ls', async (event, deviceId, remotePath) => {
  const device = client.getDevice(deviceId);
  const stream = await device.shell(['ls', '-la', remotePath]);
  return new Promise((resolve, reject) => {
    let output = '';
    stream.on('data', chunk => { output += chunk.toString(); });
    stream.on('end', () => {
      const lines = output.trim().split('\n').slice(1);
      const items = lines.map(line => {
        const parts = line.trim().split(/\s+/);
        const isDir = line.trim().startsWith('d');
        const name = parts.slice(8).join(' ') || parts[parts.length - 1];
        if (!name || name === '.' || name === '..') return null;
        return {
          name,
          type: isDir ? 'folder' : 'file',
          size: isDir ? '--' : (parts[4] || '0'),
          date: (parts[5] && parts[6]) ? `${parts[5]} ${parts[6]}` : '--',
          icon: isDir ? '📁' : getFileIcon(name)
        };
      }).filter(Boolean);
      resolve(items);
    });
    stream.on('error', reject);
  });
});

ipcMain.handle('adb-push', async (event, deviceId, localPath, remotePath) => {
  const device = client.getDevice(deviceId);
  const stats = fs.statSync(localPath);
  const readStream = fs.createReadStream(localPath);
  const transfer = await device.push(readStream, remotePath);

  return new Promise((resolve, reject) => {
    const totalSize = stats.size;

    // Fallback streaming progress (works across most adbkit versions)
    let sent = 0;
    readStream.on('data', (chunk) => {
      sent += chunk.length;
      mainWindow.webContents.send('transfer-progress', {
        id: `push-${remotePath}`,
        bytesTransferred: sent,
        bytesTotal: totalSize
      });
    });

    transfer.on('error', (err) => reject(err.message));
    transfer.on('end', () => resolve({ success: true }));
  });
});

ipcMain.handle('adb-pull', async (event, deviceId, remotePath, localPath) => {
  const device = client.getDevice(deviceId);
  const dir = path.dirname(localPath);
  await fs.promises.mkdir(dir, { recursive: true });
  const writeStream = fs.createWriteStream(localPath);
  const transfer = await device.pull(remotePath);

  return new Promise((resolve, reject) => {
    // Progress approximation via data events
    let received = 0;
    let reportedTotal = 0;

    transfer.on('progress', (stats) => {
      if (stats && stats.bytesTransferred) {
        received = stats.bytesTransferred;
        if (stats.bytesTotal) reportedTotal = stats.bytesTotal;
        mainWindow.webContents.send('transfer-progress', {
          id: `pull-${remotePath}`,
          bytesTransferred: received,
          bytesTotal: reportedTotal
        });
      }
    });

    transfer.on('data', (chunk) => {
      received += chunk.length;
    });

    transfer.pipe(writeStream);
    transfer.on('end', () => resolve({ success: true }));
    transfer.on('error', (err) => reject(err.message));
  });
});

/* ----- Companion App / Wi-Fi Upload ----- */

ipcMain.handle('http-upload', async (event, deviceIp, localPath, remoteName) => {
  const http = require('http');
  const stat = fs.statSync(localPath);
  const size = stat.size;
  const readStream = fs.createReadStream(localPath);

  return new Promise((resolve, reject) => {
    const options = {
      host: deviceIp,
      port: 8080,
      path: `/upload?name=${encodeURIComponent(remoteName)}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': size
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true, body });
        } else {
          reject(new Error(`HTTP ${res.statusCode}`));
        }
      });
    });

    let uploaded = 0;
    readStream.on('data', chunk => {
      uploaded += chunk.length;
      mainWindow.webContents.send('transfer-progress', {
        id: `http-${localPath}`,
        bytesTransferred: uploaded,
        bytesTotal: size
      });
    });

    readStream.pipe(req);
    req.on('error', reject);
  });
});
