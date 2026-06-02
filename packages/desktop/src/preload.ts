import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  enginePath: (name: string) => `engines/${name}`,
  onMenuAction: (callback: (action: string, data?: string) => void) => {
    ipcRenderer.on('new-game', () => callback('new-game'));
    ipcRenderer.on('switch-game', (_e, gameId: string) => callback('switch-game', gameId));
  },
});
