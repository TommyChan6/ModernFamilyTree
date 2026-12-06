import { onMounted, onBeforeUnmount } from 'vue'
import { useMainStore } from '../../store/index.js'
import { singleKeyAllowed } from '../../lib/shortcuts'

// "/" jumps to a view's search box (Directory, Relationships) — the same key the
// Browse page uses. Ignored while typing anywhere, while an overlay, modal or
// full-screen page is up, and when single-key shortcuts are switched off.
export function useSlashSearch(searchRef, isActive = () => true) {
  const store = useMainStore()
  function onKeydown(e) {
    if (e.key !== '/' || e.defaultPrevented || !singleKeyAllowed(e)) return
    const el = e.target
    if (
      el &&
      (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable)
    )
      return
    if (!store.authUser || store.curtain?.active || store.modalOpen || store.formOpen) return
    if (
      store.appSettingsOpen ||
      store.userPageOpen ||
      store.projectsPageOpen ||
      store.browsePageOpen
    )
      return
    if (document.querySelector('.home, [aria-modal="true"]')) return
    if (!isActive()) return
    e.preventDefault()
    searchRef.value?.focus()
  }
  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
