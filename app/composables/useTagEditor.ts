import type { User } from 'firebase/auth'
import type { Song, Tag } from './useSong'
import { useDevApi } from './useSong'

// all: 対象の全曲に付いている / some: 一部の曲にだけ付いている / none: どの曲にも付いていない
export type TagState = 'all' | 'some' | 'none'

interface Option {
  currentUser: Ref<User | null>
  // 保存後に一覧を取り直す
  onSaved: () => Promise<void>
}

const initialStateOf = (songs: Song[], tagId: string): TagState => {
  const count = songs.filter((song) =>
    song.tags.some((tag) => tag.id === tagId),
  ).length
  if (count === 0) {
    return 'none'
  }
  return count === songs.length ? 'all' : 'some'
}

// 曲へのタグの付け外し。開発サーバーの API に書き込むためローカル専用
// 1 曲でも複数曲でも同じ仕組みで扱う（1 曲なら some にはならない）
export const useTagEditor = ({ currentUser, onSaved }: Option) => {
  // Storage から読んでいる場合は保存しても一覧に反映されないので、編集も出さない
  const canEdit = computed(() => useDevApi && currentUser.value !== null)

  const targets = ref<Song[]>([])
  const isOpen = computed(() => targets.value.length > 0)
  const allTags = ref<Tag[]>([])
  const initialStates = ref<Record<string, TagState>>({})
  const states = ref<Record<string, TagState>>({})
  const loading = ref(false)
  const saving = ref(false)
  const errorMessage = ref<string | null>(null)

  const authHeaders = async () => {
    const user = currentUser.value
    if (!user) {
      throw new Error('ログインしていません')
    }
    return { Authorization: `Bearer ${await user.getIdToken()}` }
  }

  const stateOf = (tagId: string): TagState => states.value[tagId] ?? 'none'

  const open = async (songs: Song[]) => {
    if (songs.length === 0) {
      return
    }
    targets.value = songs
    allTags.value = []
    initialStates.value = {}
    states.value = {}
    errorMessage.value = null
    loading.value = true
    try {
      // DB を直接変更していることもあるので毎回取り直す
      allTags.value = await $fetch<Tag[]>('/api/tags', {
        headers: await authHeaders(),
      })
      initialStates.value = Object.fromEntries(
        allTags.value.map((tag) => [tag.id, initialStateOf(songs, tag.id)]),
      )
      states.value = { ...initialStates.value }
    } catch (error) {
      console.error(error)
      errorMessage.value = 'タグの一覧を取得できませんでした'
    } finally {
      loading.value = false
    }
  }

  const close = () => {
    if (saving.value) {
      return
    }
    targets.value = []
  }

  // 全曲に付ける → 全曲から外す → （元が一部だけなら）元に戻す、の順に切り替える
  const toggle = (tagId: string) => {
    const current = stateOf(tagId)
    const initial = initialStates.value[tagId] ?? 'none'
    const next: TagState =
      current === 'all'
        ? 'none'
        : current === 'none' && initial === 'some'
          ? 'some'
          : 'all'
    states.value = { ...states.value, [tagId]: next }
  }

  // 元の状態から変わったものだけを送る
  const changes = computed(() => {
    const add: string[] = []
    const remove: string[] = []
    for (const [tagId, state] of Object.entries(states.value)) {
      if (state === initialStates.value[tagId]) {
        continue
      }
      if (state === 'all') {
        add.push(tagId)
      } else if (state === 'none') {
        remove.push(tagId)
      }
    }
    return { add, remove }
  })

  const hasChanges = computed(
    () => changes.value.add.length > 0 || changes.value.remove.length > 0,
  )

  const save = async () => {
    if (!isOpen.value || saving.value) {
      return
    }
    if (!hasChanges.value) {
      close()
      return
    }
    saving.value = true
    errorMessage.value = null
    try {
      await $fetch('/api/songs/tags', {
        method: 'POST',
        headers: await authHeaders(),
        body: {
          songIds: targets.value.map((song) => song.id),
          ...changes.value,
        },
      })
      await onSaved()
      saving.value = false
      close()
    } catch (error) {
      console.error(error)
      errorMessage.value = '保存できませんでした'
    } finally {
      saving.value = false
    }
  }

  return {
    canEdit,
    targets,
    isOpen,
    allTags,
    stateOf,
    loading,
    saving,
    hasChanges,
    errorMessage,
    open,
    close,
    toggle,
    save,
  }
}
