import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'
import Store from 'electron-store'
import { registerImageIpc } from './ipc/images'
import { registerProfileIpc } from './ipc/profiles'
import { registerCullingIpc } from './ipc/culling'
import { registerEditIpc } from './ipc/edit'
import { registerExportIpc } from './ipc/export'
import { initAutoUpdater } from './updater'

// vite-plugin-electron injects these env vars.
const DIST = path.join(__dirname, '../dist')
const DIST_ELECTRON = __dirname
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

const store = new Store<{ lastSessionId: number | null }>({
  defaults: { lastSessionId: null },
})

let win: BrowserWindow | null = null

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#1a1a1a',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(DIST_ELECTRON, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(DIST, 'index.html'))
    initAutoUpdater(win)
  }
}

function registerIpc() {
  registerImageIpc()
  registerProfileIpc()
  registerCullingIpc()
  registerEditIpc()
  registerExportIpc()

  ipcMain.handle('settings:get-last-session', () => store.get('lastSessionId'))
  ipcMain.handle('settings:set-last-session', (_e, id: number) => {
    store.set('lastSessionId', id)
  })
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
  win = null
})
