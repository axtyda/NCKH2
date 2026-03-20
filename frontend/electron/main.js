const electron = require('electron');
console.log('Electron version:', process.versions.electron);
console.log('Node version:', process.versions.node);
console.log('Electron object:', electron);
console.log('Electron keys:', Object.keys(electron));

const app = electron.app;
const BrowserWindow = electron.BrowserWindow;
const ipcMain = electron.ipcMain;

console.log('app:', app);
console.log('BrowserWindow:', BrowserWindow);

const path = require('path');

function createWindow() {
  console.log('Creating window...');
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 700,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Mở toàn màn hình khi khởi động
  mainWindow.maximize();

  ipcMain.handle('window:minimize', () => mainWindow.minimize());
  ipcMain.handle('window:maximize', () => mainWindow.maximize());
  ipcMain.handle('window:unmaximize', () => mainWindow.unmaximize());
  ipcMain.handle('window:toggleMaximize', () => {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow.close());
  ipcMain.handle('window:isMaximized', () => mainWindow.isMaximized());

  // Load the app
  mainWindow.loadURL('http://localhost:5173');
  
  // Open DevTools in development
  mainWindow.webContents.openDevTools();

  return mainWindow;
}

if (app && app.whenReady) {
  app.whenReady().then(createWindow);
} else {
  console.error('app.whenReady not available!');
  // Try alternative
  if (app && app.on) {
    app.on('ready', createWindow);
  }
}
