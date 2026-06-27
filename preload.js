const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Filesystem
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  listFiles: (dirPath) => ipcRenderer.invoke('list-files', dirPath),
  getSpecialPath: (name) => ipcRenderer.invoke('get-special-path', name),
  openFolder: (folderPath) => ipcRenderer.invoke('open-folder', folderPath),

  // ADB
  adbListDevices: () => ipcRenderer.invoke('adb-list-devices'),
  adbShellLs: (deviceId, remotePath) => ipcRenderer.invoke('adb-shell-ls', deviceId, remotePath),
  adbPush: (deviceId, localPath, remotePath) => ipcRenderer.invoke('adb-push', deviceId, localPath, remotePath),
  adbPull: (deviceId, remotePath, localPath) => ipcRenderer.invoke('adb-pull', deviceId, remotePath, localPath),

  // Wi-Fi companion
  httpUpload: (deviceIp, localPath, remoteName) => ipcRenderer.invoke('http-upload', deviceIp, localPath, remoteName),

  // Progress events
  onProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('transfer-progress', listener);
    return () => ipcRenderer.removeListener('transfer-progress', listener);
  }
});
