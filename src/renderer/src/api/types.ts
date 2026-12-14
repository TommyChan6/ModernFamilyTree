import type { ApiResult } from '../../../shared/types'

// The renderer-side data-access contract. Components and the Pinia store only
// ever see this surface; which backend sits behind it is decided in index.ts.
export interface ApiBackend {
  invoke(channel: string, data?: unknown): Promise<ApiResult>
  /** Turn a stored image reference (file path or data URL) into a displayable URL. */
  getImageUrl(ref: string | null | undefined): string | null
  /** Media attachments (shared/media.ts): a stored ref → a playable URL, or
   *  null when unavailable (web object URLs — release them when done). */
  getMediaUrl?(ref: string): Promise<string | null>
  releaseMediaUrl?(ref: string): void
  /** A dropped File → a media:add pick, or null when it can't be taken. */
  stageMediaFile?(file: File): MediaPick | null
  /** Open a stored attachment in the OS's default app (desktop only). */
  openMediaExternal?(ref: string): Promise<boolean>
}

/** What media:openDialog / stageMediaFile hand back for media:add. */
export interface MediaPick {
  src: string
  name: string
  size: number
  mime: string
}

declare global {
  interface Window {
    /** Present only inside Electron — exposed by src/preload/index.js. */
    electronAPI?: {
      invoke(channel: string, data?: unknown): Promise<ApiResult>
      getImageUrl(filePath: string | null | undefined): string | null
      getMediaUrl?(ref: string | null | undefined): string | null
      getPathForFile?(file: File): string | null
    }
  }
}
