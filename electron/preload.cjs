const { contextBridge } = require('electron');

// Expose a minimal API surface; extend later as needed.
contextBridge.exposeInMainWorld('electronAPI', {
  // placeholder for future methods
});
