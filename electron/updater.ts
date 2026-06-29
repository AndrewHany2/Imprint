import { autoUpdater } from 'electron-updater'
import { ipcMain, type BrowserWindow } from 'electron'

// Wires up auto-updates against GitHub Releases (configured via the `publish`
// block in electron-builder.yml). electron-updater reads the bundled app-update.yml
// that electron-builder generates from that config, so no URLs are hardcoded here.
export function initAutoUpdater(win: BrowserWindow) {
  // Don't run in dev — there's no packaged app-update.yml and no real version to compare.
  if (process.env['VITE_DEV_SERVER_URL']) return

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  // Renderer asks to apply the downloaded update now (from the update prompt).
  ipcMain.handle('update:restart', () => {
    autoUpdater.quitAndInstall()
  })

  autoUpdater.on('error', (err) => {
    console.error('[updater] error:', err?.message ?? err)
  })
  autoUpdater.on('update-available', (info) => {
    console.log('[updater] update available:', info.version)
  })
  autoUpdater.on('update-not-available', () => {
    console.log('[updater] no update available')
  })
  autoUpdater.on('download-progress', (p) => {
    console.log(`[updater] downloading ${Math.round(p.percent)}%`)
  })
  autoUpdater.on('update-downloaded', (info) => {
    console.log('[updater] update downloaded:', info.version)
    // Notify the renderer so it can prompt the user to restart.
    win.webContents.send('update:downloaded', { version: info.version })
  })

  // Fire and forget — failures are surfaced via the 'error' event above.
  autoUpdater.checkForUpdatesAndNotify().catch((err) => {
    console.error('[updater] check failed:', err?.message ?? err)
  })
}
