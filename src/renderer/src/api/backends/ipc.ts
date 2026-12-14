import type { ApiBackend } from '../types'

// Electron backend: a direct passthrough to the preload bridge. Kept as thin
// as possible — this sits under every data access in the desktop app.
export const ipcBackend: ApiBackend = {
  invoke: (channel, data) => window.electronAPI!.invoke(channel, data),
  getImageUrl: (ref) => window.electronAPI!.getImageUrl(ref),
  getMediaUrl: async (ref) => window.electronAPI!.getMediaUrl?.(ref) ?? null,
  // Desktop media:add copies the dropped file from its real path.
  stageMediaFile: (file) => {
    const src = window.electronAPI!.getPathForFile?.(file)
    return src ? { src, name: file.name, size: file.size, mime: file.type || '' } : null
  },
  openMediaExternal: async (ref) =>
    !!(await window.electronAPI!.invoke('media:openExternal', { ref }))?.success
}
