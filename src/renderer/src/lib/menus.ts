// Shared right-click menu builders, so a person (or a relationship, a
// project, a scene) offers the same verbs in every view. Views add their own
// verbs through `extra` and open the result with openContextMenu():
//
//   const m = personMenu(p.id, { extra: [{ label: t('ctx.person.focus'), … }] })
//   openContextMenu(e, m.items, m.header)
//
// Everything here goes through store actions (never api.invoke directly).
import { translate as t } from '../i18n'
import { useMainStore } from '../store/index.js'
import { confirmDialog, promptDialog, toast } from './dialogs.js'
import { undoToast } from './undoToast.js'
import { nounLabel, relTypeLabel, defaultNameLabel } from './dataLabels'
import type { MenuEntry, MenuHeader, MenuInput, MenuItem } from './contextMenu'
import { DOC_TOPICS, VIEW_TOPIC } from '../components/docs/docsCatalog'
import { nodeColor } from '../components/graph/linkHelpers.js'

export interface BuiltMenu {
  items: MenuInput[]
  header: MenuHeader | null
}

/** "Learn about <topic>" — opens the Documentation page on that topic. */
export function docsEntry(topic: string): MenuItem | null {
  const id = topic.split('#')[0]
  if (!DOC_TOPICS.some((d) => d.id === id)) return null
  return {
    id: 'docs',
    label: t('ctx.learnAbout', { topic: t(`docs.topics.${id}.title`) }),
    icon: 'book-open',
    run: () => useMainStore().openDocs(topic)
  }
}

/** The docs entry for a workspace view. */
export function viewDocsEntry(view: string): MenuItem | null {
  return VIEW_TOPIC[view] ? docsEntry(VIEW_TOPIC[view]) : null
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast(t('ctx.copied', { text: text.length > 40 ? text.slice(0, 39) + '…' : text }), {
      tone: 'success',
      icon: 'copy'
    })
  } catch {
    toast(t('ctx.copyFailed'), { tone: 'error' })
  }
}

// ── People ───────────────────────────────────────────────────────────────────

type Store = ReturnType<typeof useMainStore>

function personOf(store: Store, id: string) {
  return store.persons.find((p: { id: string }) => p.id === id) || null
}
function nameOf(store: Store, id: string): string {
  return personOf(store, id)?.name || t('graphActions.unnamed')
}

function lifeSpan(p: { birth?: unknown; death?: unknown } | null): string {
  const y = (d: unknown) =>
    d && typeof d === 'object' && 'year' in d && (d as { year?: number }).year != null
      ? String((d as { year: number }).year)
      : ''
  const b = y(p?.birth)
  const d = y(p?.death)
  if (!b && !d) return ''
  return `${b || '?'} – ${d}`.trim()
}

/** Confirm, then delete people as one undo step (with an Undo toast). */
export async function deletePeople(ids: string[]): Promise<boolean> {
  const store = useMainStore()
  if (!ids.length || store.readOnly) return false
  const count = ids.length
  const name = nameOf(store, ids[0])
  const ok = await confirmDialog({
    title: count === 1 ? t('confirm.deletePerson', { name }) : t('confirm.deletePeople', { count }),
    message:
      (count === 1 ? t('confirm.deletePersonBody') : t('confirm.deletePeopleBody')) +
      ' ' +
      t('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return false
  const res = await store.deletePersons([...ids])
  if (res?.success) {
    undoToast(
      count === 1 ? t('toasts.deletedPerson', { name }) : t('toasts.deletedPeople', { count }),
      'persons:deleteMany'
    )
    return true
  }
  return false
}

/** Open a NEW person's form already linked to `id` (as its parent / child / partner). */
export function addRelative(id: string, kind: 'parent' | 'child' | 'partner'): void {
  const store = useMainStore()
  // dir = the side the EXISTING person takes (PersonForm's intent semantics).
  const links =
    kind === 'parent'
      ? [{ personId: id, defKey: 'parent_child', dir: 'b' }]
      : kind === 'child'
        ? [{ personId: id, defKey: 'parent_child', dir: 'a' }]
        : [{ personId: id, defKey: 'spouse', dir: 'sym' }]
  if (!store.relTypeByKey.get(links[0].defKey)) {
    store.openForm()
    return
  }
  store.openForm(null, { links })
}

export interface PersonMenuOptions {
  /** View-specific verbs, shown after the shared ones. */
  extra?: MenuInput[]
  /** Replaces the single-person menu with the multi-selection one. */
  selection?: string[]
  /** Docs topic for the "Learn about" entry (default: people). */
  topic?: string
  /** Called before View profile (a view may need to select first). */
  onProfile?: () => void
}

/** The person menu: profile, edit, add relative, view verbs, copy, docs, delete. */
export function personMenu(id: string, opts: PersonMenuOptions = {}): BuiltMenu {
  const store = useMainStore()
  const sel = opts.selection && opts.selection.length > 1 ? opts.selection : null
  if (sel) return selectionMenu(sel, opts)
  const p = personOf(store, id)
  if (!p) return { items: [], header: null }
  const ro = store.readOnly
  const noun = nounLabel(store.noun).toLowerCase()
  const items: MenuInput[] = [
    {
      id: 'profile',
      label: t('ctx.person.viewProfile'),
      icon: 'id-card',
      run: () => {
        opts.onProfile?.()
        store.selectPerson(id)
      }
    },
    !ro && {
      id: 'edit',
      label: t('ctx.person.edit'),
      icon: 'pencil',
      run: () => store.openForm(p)
    },
    !ro && {
      id: 'add-relative',
      label: t('ctx.person.addRelative'),
      icon: 'user-plus',
      items: [
        {
          label: t('ctx.person.addParent'),
          icon: 'arrow-up',
          run: () => addRelative(id, 'parent')
        },
        {
          label: t('ctx.person.addChild'),
          icon: 'baby',
          run: () => addRelative(id, 'child')
        },
        {
          label: t('ctx.person.addPartner'),
          icon: 'heart-handshake',
          run: () => addRelative(id, 'partner')
        }
      ]
    },
    ...(opts.extra?.length ? [{ separator: true } as MenuEntry, ...opts.extra] : []),
    { separator: true },
    {
      id: 'copy-name',
      label: t('ctx.copyName'),
      icon: 'copy',
      run: () => copyText(p.name || '')
    },
    docsEntry(opts.topic || 'people'),
    !ro && { separator: true },
    !ro && {
      id: 'delete',
      label: t('ctx.person.delete', { noun }),
      icon: 'trash-2',
      danger: true,
      run: () => deletePeople([id])
    }
  ]
  return {
    items,
    header: {
      title: p.name || t('graphActions.unnamed'),
      subtitle: lifeSpan(p) || nounLabel(store.noun),
      color: nodeColor(p.gender, store.graphSettings, p.gender_t) || undefined,
      icon: 'user-round'
    }
  }
}

/** Several selected people: one-step bulk verbs. */
export function selectionMenu(ids: string[], opts: PersonMenuOptions = {}): BuiltMenu {
  const store = useMainStore()
  const ro = store.readOnly
  const items: MenuInput[] = [
    ...(opts.extra || []),
    { separator: true },
    {
      id: 'copy-names',
      label: t('ctx.copyNames'),
      icon: 'copy',
      run: () => copyText(ids.map((id) => nameOf(store, id)).join('\n'))
    },
    docsEntry(opts.topic || 'graph-edit'),
    !ro && { separator: true },
    !ro && {
      id: 'delete',
      label: t('ctx.person.deleteMany', { n: ids.length }),
      icon: 'trash-2',
      danger: true,
      run: () => deletePeople(ids)
    }
  ]
  return {
    items,
    header: { title: t('graphActions.selected', { n: ids.length }), icon: 'users' }
  }
}

// ── Relationships ────────────────────────────────────────────────────────────

export interface RelMenuOptions {
  onEdit?: () => void
  extra?: MenuInput[]
}

interface RelRow {
  id: string
  type: string
  person_a_id: string
  person_b_id: string
}

/** Confirm, then delete one relationship (with an Undo toast). */
export async function deleteRelationshipConfirm(r: RelRow): Promise<boolean> {
  const store = useMainStore()
  const def = store.relTypeByKey.get(r.type)
  const ok = await confirmDialog({
    title: t('confirm.deleteBond', { kind: (def ? relTypeLabel(def) : r.type).toLowerCase() }),
    message:
      t('confirm.deleteBondBetween', {
        a: nameOf(store, r.person_a_id),
        b: nameOf(store, r.person_b_id)
      }) +
      ' ' +
      t('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return false
  const res = await store.deleteRelationship(r.id)
  if (res?.success) {
    if (store.relPopup?.rel?.id === r.id) store.relPopup = null
    undoToast(t('toasts.deletedBond'), 'relationships:delete')
    return true
  }
  return false
}

export function relationshipMenu(relId: string, opts: RelMenuOptions = {}): BuiltMenu {
  const store = useMainStore()
  const r = store.relationships.find((x: RelRow) => x.id === relId) as RelRow | undefined
  if (!r) return { items: [], header: null }
  const def = store.relTypeByKey.get(r.type)
  const ro = store.readOnly
  const a = nameOf(store, r.person_a_id)
  const b = nameOf(store, r.person_b_id)
  const items: MenuInput[] = [
    opts.onEdit && {
      id: 'edit',
      label: ro ? t('ctx.rel.details') : t('ctx.rel.edit'),
      icon: ro ? 'eye' : 'pencil',
      run: opts.onEdit
    },
    {
      id: 'open-a',
      label: t('ctx.rel.open', { name: a }),
      icon: 'id-card',
      run: () => store.selectPerson(r.person_a_id)
    },
    {
      id: 'open-b',
      label: t('ctx.rel.open', { name: b }),
      icon: 'id-card',
      run: () => store.selectPerson(r.person_b_id)
    },
    ...(opts.extra?.length ? [{ separator: true } as MenuEntry, ...opts.extra] : []),
    { separator: true },
    docsEntry('relationships'),
    !ro && { separator: true },
    !ro && {
      id: 'delete',
      label: t('ctx.rel.delete'),
      icon: 'trash-2',
      danger: true,
      run: () => deleteRelationshipConfirm(r)
    }
  ]
  return {
    items,
    header: {
      title: t('ctx.rel.between', { a, b }),
      subtitle: def ? relTypeLabel(def) : r.type,
      color: def?.color || undefined,
      icon: 'link'
    }
  }
}

// ── Projects ─────────────────────────────────────────────────────────────────

/** Ask for a new project name and save it. Resolves the new name (or null). */
export async function promptRenameProject(id?: string): Promise<string | null> {
  const store = useMainStore()
  const pid = id || store.activeProjectId
  const p = store.projects.find((x: { id: string }) => x.id === pid)
  if (!p || store.readOnly) return null
  const name = await promptDialog({
    title: t('ctx.project.renameTitle'),
    label: t('ctx.project.renameLabel'),
    value: defaultNameLabel(p.name),
    placeholder: t('ctx.project.renameLabel'),
    confirmLabel: t('ctx.project.renameConfirm'),
    icon: 'folder-tree',
    maxLength: 120
  })
  if (!name || name === p.name) return null
  const res = await store.updateProject(pid, { name })
  if (res?.success) {
    toast(t('ctx.project.renamed', { name }), { tone: 'success', icon: 'pencil' })
    return name
  }
  toast(res?.error || t('pagesX.couldNotRename'), { tone: 'error' })
  return null
}

// ── Scenes ───────────────────────────────────────────────────────────────────

/** Ask for a new scene name and save it. */
export async function promptRenameScene(id: string): Promise<string | null> {
  const store = useMainStore()
  const s = store.scenes.find((x: { id: string }) => x.id === id)
  if (!s) return null
  const name = await promptDialog({
    title: t('ctx.scene.renameTitle'),
    label: t('ctx.scene.renameLabel'),
    value: defaultNameLabel(s.name),
    placeholder: t('ctx.scene.renameLabel'),
    confirmLabel: t('ctx.project.renameConfirm'),
    icon: 'layers',
    maxLength: 60
  })
  if (!name || name === s.name) return null
  await store.renameScene(id, name)
  return name
}
