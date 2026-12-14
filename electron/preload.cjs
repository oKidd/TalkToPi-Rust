const { contextBridge, ipcRenderer, webUtils } = require('electron');
const allowed = new Set(['status','message','history','assistant-stream','agent-activity','speech','level','activity','diagnostic','project-log','agent-log','dictation','confirm-close','tool-approval','tool-approval-resolved','app-update','call-dock:update','call-dock:visibility','call-dock:notification','call-dock:open-invite','call-dock:screenshot','call-dock:hover','call-dock:settings','call-dock:toggle-deafen','call-dock:leave','window-animation','themes-changed','interface-scale','pi-login-finished']);
contextBridge.exposeInMainWorld('talk', {
  invoke: (action, data) => ipcRenderer.invoke('talk:command', action, data),
  getPathForFile: file => webUtils.getPathForFile(file),
  on: (name, callback) => {
    if (!allowed.has(name)) throw Error('Evento no permitido');
    const listener = (_event, value) => callback(value);
    ipcRenderer.on(`talk:${name}`, listener);
    return () => ipcRenderer.removeListener(`talk:${name}`, listener);
  }
});
