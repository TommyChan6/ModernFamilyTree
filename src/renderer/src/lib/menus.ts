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
import {
  canNest,
  childrenIndex,
  depthOf,
  FOLDER_DEPTH_MAX,
  FOLDER_NAME_MAX,
  subtreeIds,
  treeOrder
} from '../../../shared/folders'
import { nodeColor } from '../components/graph/linkHelpers.js'
import { ANOMALY_KINDS, anomalyColor } from '../../../shared/anomalies'
import { anomalyTitle, kindName } from '../components/anomalies/anomalyText'
import { requestTrace } from './traceRequest'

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
  /** Hide the shared "Trace connection to…" (a host that can't draw one). */
  noTrace?: boolean
}

/** "Trace connection to…": hosts with their own trace pass an `extra` entry
 *  whose id starts with 'trace'; everywhere else it opens the graph's trace
 *  picker from this person. */
function traceEntry(id: string, opts: PersonMenuOptions): MenuItem | null {
  if (opts.noTrace) return null
  const own = (opts.extra || []).some(
    (e) => !!e && typeof e === 'object' && String((e as MenuItem).id || '').startsWith('trace')
  )
  if (own) return null
  return {
    id: 'trace',
    label: t('ctx.person.traceConn'),
    icon: 'route',
    run: () => {
      const store = useMainStore()
      store.activeView = 'graph'
      requestTrace(id)
    }
  }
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
    moveToFolderEntry([id]),
    anomalyEntry([id]),
    traceEntry(id, opts),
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
    moveToFolderEntry(ids),
    anomalyEntry(ids),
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

// ── Directory folders (the right dock's roster; shared/folders.ts) ───────────

interface FolderLike {
  id: string
  name: string
  parent_id: string | null
  color: string
  person_ids: string[]
}

/** Folder colours (the tag palette's hues), named for the menus. */
export const FOLDER_COLORS: ReadonlyArray<{ id: string; hex: string }> = [
  { id: 'blue', hex: '#6c8ef5' },
  { id: 'pink', hex: '#f06292' },
  { id: 'amber', hex: '#f5a623' },
  { id: 'green', hex: '#4caf72' },
  { id: 'violet', hex: '#a06cf5' },
  { id: 'teal', hex: '#26c6da' },
  { id: 'red', hex: '#ef5350' },
  { id: 'lime', hex: '#8bc34a' },
  { id: 'coral', hex: '#ff8a65' },
  { id: 'indigo', hex: '#7986cb' }
]

function folderById(store: Store, id: string | null | undefined): FolderLike | null {
  return (id && store.folders.find((f: FolderLike) => f.id === id)) || null
}

/** The project noun as a count ("3 people", "1 knight") — the Sheet's forms. */
export function countNoun(n: number): string {
  const store = useMainStore()
  const form = n === 1 ? 'one' : 'other'
  const nouns =
    !store.noun || store.noun === 'Person'
      ? t(`sheet.people.${form}`)
      : t(`sheet.customNoun.${form}`, { noun: nounLabel(store.noun).toLowerCase() })
  return `${n} ${nouns}`
}

/** "Parent / Child" — the names of a folder's ancestors (not its own). */
export function folderParentPath(id: string): string {
  const store = useMainStore()
  const names: string[] = []
  const seen = new Set<string>()
  let cur = folderById(store, folderById(store, id)?.parent_id)
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    names.unshift(cur.name)
    cur = folderById(store, cur.parent_id)
  }
  return names.join(' / ')
}

/** Everyone in a folder and the folders below it. */
export function folderPeople(id: string): string[] {
  const store = useMainStore()
  const ids = subtreeIds(store.folders, id)
  return store.folders
    .filter((f: FolderLike) => ids.has(f.id))
    .flatMap((f: FolderLike) => f.person_ids)
}

function folderFailed(res: { error?: string } | null | undefined): void {
  toast(res?.error || t('roster.failed'), { tone: 'error' })
}

/** Ask for a name, then create a folder (under `parentId`), filing `personIds`
 *  into it in the same step. Resolves to the new folder's id (or null). */
export async function promptNewFolder({
  parentId = null,
  personIds = []
}: { parentId?: string | null; personIds?: string[] } = {}): Promise<string | null> {
  const store = useMainStore()
  if (store.readOnly) return null
  const name = await promptDialog({
    title: parentId ? t('roster.newSubfolderTitle') : t('roster.newFolderTitle'),
    message: personIds.length
      ? t('roster.newFolderWith', { who: countNoun(personIds.length) })
      : '',
    label: t('roster.folderName'),
    value: t('roster.newFolderDefault'),
    placeholder: t('roster.folderName'),
    confirmLabel: t('roster.create'),
    icon: 'folder-plus',
    maxLength: FOLDER_NAME_MAX
  })
  if (!name) return null
  const res = await store.createFolder({ name, parentId, personIds })
  if (!res?.success) {
    folderFailed(res)
    return null
  }
  if (personIds.length) {
    undoToast(
      t('roster.toast.createdWith', { name, who: countNoun(personIds.length) }),
      'folders:create'
    )
  }
  return res.data.id
}

/** Ask for a folder's new name and save it. */
export async function promptRenameFolder(id: string): Promise<void> {
  const store = useMainStore()
  const f = folderById(store, id)
  if (!f || store.readOnly) return
  const name = await promptDialog({
    title: t('roster.renameTitle'),
    label: t('roster.folderName'),
    value: f.name,
    placeholder: t('roster.folderName'),
    confirmLabel: t('ctx.project.renameConfirm'),
    icon: 'pencil',
    maxLength: FOLDER_NAME_MAX
  })
  if (!name || name === f.name) return
  const res = await store.updateFolder(id, { name })
  if (!res?.success) folderFailed(res)
}

/** Delete a folder — its people and subfolders move up a level. Asks first
 *  unless the folder is empty; either way it's one undo step. */
export async function deleteFolderConfirm(id: string): Promise<boolean> {
  const store = useMainStore()
  const f = folderById(store, id)
  if (!f || store.readOnly) return false
  const people = folderPeople(id).length
  const subfolders = subtreeIds(store.folders, id).size - 1
  if (people || subfolders) {
    const parent = folderById(store, f.parent_id)
    const ok = await confirmDialog({
      title: t('roster.deleteTitle', { name: f.name }),
      message:
        (parent
          ? t('roster.deleteBodyNested', { parent: parent.name })
          : t('roster.deleteBodyTop')) +
        ' ' +
        t('dialog.undoHint'),
      confirmLabel: t('roster.deleteConfirm'),
      tone: 'danger'
    })
    if (!ok) return false
  }
  const res = await store.deleteFolder(id)
  if (!res?.success) {
    folderFailed(res)
    return false
  }
  undoToast(t('roster.toast.deleted', { name: f.name }), 'folders:delete')
  return true
}

/** File people into a folder (null = unfiled) — one undo step, with a toast
 *  saying where they went (the folder may be scrolled away or collapsed). */
export async function fileIntoFolder(
  ids: string[],
  folderId: string | null,
  { quiet = false }: { quiet?: boolean } = {}
): Promise<boolean> {
  const store = useMainStore()
  if (store.readOnly) return false
  const moving = ids.filter((id) => (store.folderOfPerson.get(id) ?? null) !== folderId)
  if (!moving.length) return false
  const res = await store.fileIntoFolder(moving, folderId)
  if (!res?.success) {
    folderFailed(res)
    return false
  }
  if (!quiet) {
    const who = moving.length === 1 ? nameOf(store, moving[0]) : countNoun(moving.length)
    const target = folderById(store, folderId)
    undoToast(
      target
        ? t('roster.toast.moved', { who, folder: target.name })
        : t('roster.toast.unfiled', { who }),
      'folders:assign'
    )
  }
  return true
}

/** "Give a special status ▸" for a person or a selection: each anomaly kind
 *  (opens the editor seeded with these people, cut to the kind's maximum),
 *  then the anomalies they already share, to edit. Hidden while read-only. */
export function anomalyEntry(ids: string[]): MenuItem | null {
  const store = useMainStore()
  if (store.readOnly || !ids.length) return null
  const items: MenuEntry[] = ANOMALY_KINDS.map((k) => ({
    id: 'anomaly:' + k.id,
    label: kindName(k.id),
    icon: k.icon,
    run: () => store.openAnomalyEditor({ kind: k.id, person_ids: ids.slice(0, k.max) })
  }))
  // Anomalies every one of these people is in (one person: all of theirs).
  const mine = store.anomalies.filter((a: { person_ids: string[] }) =>
    ids.every((id) => a.person_ids.includes(id))
  )
  if (mine.length) {
    items.push({ separator: true })
    for (const a of mine) {
      items.push({
        id: 'anomaly-edit:' + a.id,
        label: t('anomalies.editNamed', { name: anomalyTitle(a) }),
        swatch: anomalyColor(a),
        run: () => store.openAnomalyEditor({ id: a.id })
      })
    }
  }
  return { id: 'anomaly', label: t('anomalies.give'), icon: 'sparkles', items }
}

/** "Move to folder ▸" for a person or a selection (hidden while read-only). */
export function moveToFolderEntry(ids: string[]): MenuItem | null {
  const store = useMainStore()
  if (store.readOnly || !ids.length) return null
  const current = new Set(ids.map((id) => store.folderOfPerson.get(id) ?? null))
  const only = current.size === 1 ? [...current][0] : undefined
  const items: MenuEntry[] = []
  if (store.folders.length) {
    items.push({
      id: 'unfiled',
      label: t('roster.unfiled'),
      icon: 'inbox',
      checked: only === null,
      run: () => fileIntoFolder(ids, null)
    })
    items.push({ separator: true })
    for (const f of treeOrder(store.folders)) {
      const path = folderParentPath(f.id)
      items.push({
        id: 'folder:' + f.id,
        label: f.name,
        ...(path ? { hint: path } : {}),
        ...(f.color ? { swatch: f.color } : { icon: 'folder' }),
        checked: only === f.id,
        run: () => fileIntoFolder(ids, f.id)
      })
    }
    items.push({ separator: true })
  }
  items.push({
    id: 'new-folder',
    label: t('roster.newFolderEllipsis'),
    icon: 'folder-plus',
    run: () => promptNewFolder({ personIds: ids })
  })
  return { id: 'move-to-folder', label: t('roster.moveTo'), icon: 'folder-input', items }
}

/** A folder's menu (the roster's folder rows: right-click or its ⋯ button). */
export function folderMenu(id: string): BuiltMenu {
  const store = useMainStore()
  const f = folderById(store, id)
  if (!f) return { items: [], header: null }
  const ro = store.readOnly
  const people = folderPeople(id)
  const siblings = childrenIndex(store.folders).get(f.parent_id) || []
  const at = siblings.findIndex((x) => x.id === id)
  const subtree = subtreeIds(store.folders, id)
  const roomBelow = depthOf(store.folders, id) < FOLDER_DEPTH_MAX
  const noun = nounLabel(store.noun).toLowerCase()
  const moveTargets: MenuEntry[] = [
    {
      id: 'top',
      label: t('roster.topLevel'),
      icon: 'folder-tree',
      checked: f.parent_id === null,
      run: () => f.parent_id !== null && store.moveFolder(id, null).then(reportMove)
    },
    { separator: true },
    ...treeOrder(store.folders)
      .filter((x) => !subtree.has(x.id))
      .map((x): MenuItem => ({
        id: 'into:' + x.id,
        label: x.name,
        ...(folderParentPath(x.id) ? { hint: folderParentPath(x.id) } : {}),
        ...(x.color ? { swatch: x.color } : { icon: 'folder' }),
        checked: f.parent_id === x.id,
        disabled: !canNest(store.folders, id, x.id),
        run: () => f.parent_id !== x.id && store.moveFolder(id, x.id).then(reportMove)
      }))
  ]
  const items: MenuInput[] = [
    !ro && {
      id: 'add-person',
      label: t('roster.addHere', { noun }),
      icon: 'user-plus',
      run: () => store.openForm(null, { folderId: id })
    },
    !ro && {
      id: 'new-subfolder',
      label: t('roster.newSubfolder'),
      icon: 'folder-plus',
      disabled: !roomBelow,
      run: () => promptNewFolder({ parentId: id })
    },
    {
      id: 'select-people',
      label: t('roster.selectPeople'),
      icon: 'users',
      hint: String(people.length),
      disabled: !people.length,
      run: () => store.selectPeople(people)
    },
    !ro && { separator: true },
    !ro && {
      id: 'rename',
      label: t('roster.rename'),
      icon: 'pencil',
      kbd: 'F2',
      run: () => promptRenameFolder(id)
    },
    !ro && {
      id: 'color',
      label: t('roster.color'),
      icon: 'palette',
      items: [
        {
          id: 'color:none',
          label: t('roster.colors.none'),
          icon: 'folder',
          checked: !f.color,
          run: () => store.updateFolder(id, { color: '' })
        },
        { separator: true },
        ...FOLDER_COLORS.map((c): MenuItem => ({
          id: 'color:' + c.id,
          label: t('roster.colors.' + c.id),
          swatch: c.hex,
          checked: f.color === c.hex,
          run: () => store.updateFolder(id, { color: c.hex })
        }))
      ]
    },
    !ro && { id: 'move', label: t('roster.moveFolder'), icon: 'folder-input', items: moveTargets },
    !ro && {
      id: 'move-up',
      label: t('roster.moveUp'),
      icon: 'arrow-up',
      disabled: at <= 0,
      run: () => store.moveFolder(id, f.parent_id, siblings[at - 1]?.id ?? null)
    },
    !ro && {
      id: 'move-down',
      label: t('roster.moveDown'),
      icon: 'arrow-down',
      disabled: at === -1 || at >= siblings.length - 1,
      run: () => store.moveFolder(id, f.parent_id, siblings[at + 2]?.id ?? null)
    },
    { separator: true },
    docsEntry('people#folders'),
    !ro && { separator: true },
    !ro && {
      id: 'delete',
      label: t('roster.delete'),
      icon: 'trash-2',
      kbd: 'Del',
      danger: true,
      run: () => deleteFolderConfirm(id)
    }
  ]
  return {
    items,
    header: {
      title: f.name,
      subtitle: countNoun(people.length),
      ...(f.color ? { color: f.color } : {}),
      icon: 'folder'
    }
  }
}

function reportMove(res: { success?: boolean; error?: string } | null | undefined): void {
  if (!res?.success) folderFailed(res)
}
