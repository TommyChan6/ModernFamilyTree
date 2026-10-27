// Single-key shortcuts switch (WCAG 2.1.4 Character Key Shortcuts).
//
// Bare letter / digit / punctuation hotkeys (graph `T`/`Q`/`E`, map tool letters,
// timeline 1–6, `?`…) collide with speech-input and screen-reader keys, so the
// user can turn them all off in Settings → General. Shortcuts that need a
// modifier (Ctrl/Alt/Cmd + key) and Escape/arrow/Enter/Delete are NOT affected.
// Per-viewer, like the other UI-comfort preferences (localStorage).
import { ref, watch } from 'vue'

const STORAGE_KEY = 'familytree.singleKeyShortcuts'

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

/** Reactive on/off (default on). Bind a Settings switch to it. */
export const singleKeyShortcuts = ref(read())

watch(singleKeyShortcuts, (on) => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? '1' : '0')
  } catch {
    /* private window / blocked storage: the choice just doesn't persist */
  }
})

/**
 * Gate for a hotkey handler: `if (!singleKeyAllowed(e)) return`. True for any
 * keystroke with Ctrl/Alt/Meta held (those are never "single key"), otherwise
 * true only while the user keeps single-key shortcuts enabled.
 */
export function singleKeyAllowed(
  e?: Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey'>
): boolean {
  if (e && (e.ctrlKey || e.altKey || e.metaKey)) return true
  return singleKeyShortcuts.value
}
