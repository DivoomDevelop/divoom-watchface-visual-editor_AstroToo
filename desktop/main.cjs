const path = require("node:path");
const { app, BrowserWindow, ipcMain, net, protocol, shell } = require("electron");
const { APP_ORIGIN, handleAppRequest } = require("./routes.cjs");
const { createDesktopUpdater } = require("./updates.cjs");

protocol.registerSchemesAsPrivileged([
  { scheme: "astrotoo", privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

const hasInstanceLock = app.requestSingleInstanceLock();
if (!hasInstanceLock) app.quit();

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "AstroToo Watchface Editor",
    width: 1440,
    height: 900,
    minWidth: 1050,
    minHeight: 680,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => { mainWindow = null; });
  mainWindow.loadURL(`${APP_ORIGIN}/`);
}

if (hasInstanceLock) {
  app.setName("AstroToo Watchface Editor");
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    const bundleRoot = path.join(app.getAppPath(), "dist");
    const assetRoot = path.join(app.getPath("userData"), "downloaded-assets");
    protocol.handle("astrotoo", (request) => handleAppRequest(request, { bundleRoot, assetRoot, net }));
    const updates = createDesktopUpdater({
      app, shell, fetch: (url, options) => net.fetch(url, options),
      notify: (state) => mainWindow?.webContents.send("desktop-update:state", state)
    });
    const updateCommands = {
      "desktop-update:get-state": updates.getState,
      "desktop-update:check": updates.check,
      "desktop-update:apply": updates.apply,
      "desktop-update:install": updates.install
    };
    for (const [channel, handler] of Object.entries(updateCommands)) {
      ipcMain.handle(channel, (event) => {
        if (event.sender !== mainWindow?.webContents || event.senderFrame?.parent ||
            event.senderFrame?.url !== `${APP_ORIGIN}/`) throw new Error("Invalid desktop update request");
        return handler();
      });
    }
    createWindow();
    void updates.check();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
