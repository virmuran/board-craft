export {};

declare global {
  interface Window {
    electronAPI?: {
      platform: string;
      enginePath: (name: string) => string;
      onMenuAction: (callback: (action: string, data?: string) => void) => void;
    };
  }
}
