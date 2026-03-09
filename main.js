const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs').promises;

/**
 * 获取数据文件路径
 * @returns {string} 数据文件的绝对路径
 */
const getDataPath = () => path.join(app.getPath('userData'), 'notes-data.json');

// 默认数据结构
const DEFAULT_DATA = {
  notes: [
    { id: 'welcome-1', content: '✨ 轻点➕新增便签\n\n📌 双击编辑\n\n❌ 删除后进入历史\n\n🗂️ 点击📋查看历史' }
  ],
  deletedNotes: []
};

/**
 * 读取数据文件
 * @returns {Promise<Object>} 包含便签数据的对象
 */
async function readData() {
  try {
    const data = await fs.readFile(getDataPath(), 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    return DEFAULT_DATA;
  }
}

/**
 * 写入数据到文件
 * @param {Object} data 要保存的数据
 */
async function writeData(data) {
  try {
    await fs.writeFile(getDataPath(), JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('保存数据失败:', err);
  }
}

let mainWindow = null;
let tray = null;

// 禁用硬件加速，防止访问系统颜色文件
app.disableHardwareAcceleration();

/**
 * 强制显示窗口
 */
function forceShowWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.setAlwaysOnTop(true);
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(false);
    }
  }, 2000);
}

/**
 * 创建系统托盘
 */
function createTray() {
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAAARzQklUCAgICHwIZIgAAAAuSURBVDhPY2RgYPjPABf8B4r9J4MxMjIyMjIwMDDg04AT4NPAyMgIAJ3MAf3RtTl1dodfhwAAAABJRU5ErkJggg==');
  tray = new Tray(icon);
  const contextMenu = Menu.buildFromTemplate([
    { label: '显示', click: forceShowWindow },
    { label: '退出', click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.setToolTip('透明便签');
  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) {
      forceShowWindow();
    } else {
      mainWindow.minimize();
    }
  });
}

/**
 * 创建主窗口
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 640,
    height: 640,
    minWidth: 190,
    minHeight: 190,
    x: 60,
    y: 60,
    transparent: true,
    frame: false,
    backgroundColor: '#00000000',
    hasShadow: true,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    show: false
  });
  mainWindow.loadFile('index.html');
  mainWindow.once('ready-to-show', forceShowWindow);
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.minimize();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  // 监听窗口移动事件，允许窗口自由移动
  mainWindow.on('will-move', (event, newBounds) => {
    // 移除屏幕边界限制，允许窗口自由移动
    // 这样当用户拖动便签时，主窗口也能相应调整，以容纳便签
  });

  // 监听窗口调整大小事件，只限制最小大小
  mainWindow.on('will-resize', (event, newBounds) => {
    let newWidth = newBounds.width;
    let newHeight = newBounds.height;
    
    // 只限制最小宽度和高度
    if (newWidth < 190) newWidth = 190;
    if (newHeight < 190) newHeight = 190;
    
    // 如果大小有调整，阻止默认调整大小并设置新大小
    if (newWidth !== newBounds.width || newHeight !== newBounds.height) {
      event.preventDefault();
      mainWindow.setSize(newWidth, newHeight);
    }
  });
}

// 确保应用只运行一个实例
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', forceShowWindow);
  app.whenReady().then(() => {
    // 先创建托盘图标，确保尽快显示
    createTray();
    // 再创建窗口
    createWindow();
    ipcMain.handle('get-data', readData);
    ipcMain.on('save-data', async (event, data) => { await writeData(data); });
    ipcMain.handle('get-auto-launch', () => app.getLoginItemSettings().openAtLogin);
    ipcMain.on('set-auto-launch', (event, flag) => {
      app.setLoginItemSettings({ openAtLogin: flag, openAsHidden: false });
    });
    ipcMain.on('minimize-window', () => { if (mainWindow) mainWindow.minimize(); });
    ipcMain.on('resize-window', (event, width, height) => {
      if (mainWindow) {
        mainWindow.setSize(width, height);
      }
    });
  });
}

// 当应用被激活时
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else forceShowWindow();
});

// 捕获未处理的异常
process.on('uncaughtException', (err) => {
  console.error('未处理的异常:', err);
  // 继续运行，不崩溃
});

app.isQuitting = false;
app.on('before-quit', () => { app.isQuitting = true; });