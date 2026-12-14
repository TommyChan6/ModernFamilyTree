import { contextBridge, ipcRenderer, webUtils } from 'electron'
contextBridge.exposeInMainWorld('electronAPI', {
  invoke: (channel, data) => ipcRenderer.invoke(channel, data),
  getImageUrl: (filePath) => {
    if (!filePath) return null
    // Normalize to forward slashes and encode each path segment
    const normalized = filePath.replace(/\\/g, '/')
    return 'appimg://img/' + normalized.split('/').map(encodeURIComponent).join('/')
  },
  // A stored media attachment ref (`<uuid>.<ext>`) → its streaming URL
  // (src/main/mediaFiles.js serves only refs inside userData/media).
  getMediaUrl: (ref) => (ref ? 'appmedia://media/' + encodeURIComponent(ref) : null),
  // The real path of a file dropped onto the page (File.path is gone in
  // newer Electron) — media:add copies it into userData/media.
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null
    } catch (_) {
      return null
    }
  }
})
