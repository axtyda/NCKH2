const electron = require('electron');
console.log('Electron version:', process.versions.electron);
console.log('Node version:', process.versions.node);
console.log('Electron object:', electron);
console.log('Electron keys:', Object.keys(electron));

const app = electron.app;
const BrowserWindow = electron.BrowserWindow;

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
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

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
