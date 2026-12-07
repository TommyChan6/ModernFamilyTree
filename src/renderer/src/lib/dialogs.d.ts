// Types for dialogs.js — in-app confirm / alert / prompt dialogs and toasts.
export interface DialogOpts {
  title?: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  icon?: string
  [key: string]: unknown
}
export interface PromptOpts extends DialogOpts {
  value?: string
  placeholder?: string
  label?: string
  maxLength?: number
  allowEmpty?: boolean
}
export interface ToastOpts {
  tone?: 'info' | 'success' | 'warning' | 'error' | string
  duration?: number
  action?: { label: string; run: () => void }
  [key: string]: unknown
}
export const dialogState: { dialogs: unknown[]; toasts: unknown[] }
export function confirmDialog(opts?: DialogOpts): Promise<boolean>
export function alertDialog(opts?: DialogOpts): Promise<void>
export function promptDialog(opts?: PromptOpts): Promise<string | null>
export function settleDialog(id: number, value: unknown): void
export const TONE_ICON: Record<string, string>
export function toast(message: string, opts?: ToastOpts): number
export function dismissToast(id: number): void
export function holdToast(id: number, held: boolean): void
