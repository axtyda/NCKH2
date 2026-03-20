const { app, BrowserWindow } = require('electron');

console.log('Starting Electron...');
console.log('app:', app);
console.log('BrowserWindow:', BrowserWindow);

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
    }
  });
  mainWindow.loadURL('http://localhost:5173');
  mainWindow.webContents.openDevTools();
}

app.on('ready', createWindow);
