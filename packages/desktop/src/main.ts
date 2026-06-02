import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import path from 'path';

let mainWindow: BrowserWindow | null = null;

function buildMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: '文件',
      submenu: [
        { label: '新游戏', accelerator: 'CmdOrCtrl+N', click: () => mainWindow?.webContents.send('new-game') },
        { type: 'separator' },
        { label: '退出', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: '游戏',
      submenu: [
        { label: '五子棋', click: () => mainWindow?.webContents.send('switch-game', 'gomoku') },
        { label: '国际跳棋', click: () => mainWindow?.webContents.send('switch-game', 'checkers') },
        { label: '中国象棋', click: () => mainWindow?.webContents.send('switch-game', 'xiangqi') },
        { label: '国际象棋', click: () => mainWindow?.webContents.send('switch-game', 'chess') },
        { label: '围棋', click: () => mainWindow?.webContents.send('switch-game', 'go') },
        { label: '斗地主', click: () => mainWindow?.webContents.send('switch-game', 'doudizhu') },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: '开发者工具', accelerator: 'F12', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '放大', accelerator: 'CmdOrCtrl+=', role: 'zoomIn' },
        { label: '缩小', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { label: '重置缩放', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于弈坊', click: () => {
          const { dialog } = require('electron');
          dialog.showMessageBox(mainWindow!, {
            type: 'info',
            title: '关于弈坊',
            message: '弈坊 Board Craft v0.1.0',
            detail: '经典棋牌游戏教学与AI对战平台\n© 2026 沐然 & Contributors\nAGPL-3.0 License',
          });
        }},
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: '弈坊 - 经典棋牌',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'packages', 'desktop', 'dist', 'renderer', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
