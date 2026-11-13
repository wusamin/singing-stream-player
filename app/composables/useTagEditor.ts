import type { User } from 'firebase/auth'
import type { Song, Tag } from './useSong'
import { useDevApi } from './useSong'

interface Option {
  currentUser: Ref<User | null>
  // 保存後に一覧を取り直す
  onSaved: () => Promise<void>
}

// 曲へのタグの付け外し。開発サーバーの API に書き込むためローカル専用
export const useTagEditor = ({ currentUser, onSaved }: Option) => {
  // Storage から読んでいる場合は保存しても一覧に反映されないので、編集も出さない
  const canEdit = computed(() => useDevApi && currentUser.value !== null)

  const target = ref<Song | null>(null)
  const allTags = ref<Tag[]>([])
  const selectedTagIds = ref<string[]>([])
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

  const open = async (song: Song) => {
    target.value = song
    selectedTagIds.value = song.tags.map((tag) => tag.id)
    errorMessage.value = null
    loading.value = true
    try {
      // タグは別の曲の編集で増減しないが、DB を直接変更していることもあるので毎回取り直す
      allTags.value = await $fetch<Tag[]>('/api/tags', {
        headers: await authHeaders(),
      })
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
    target.value = null
  }

  const toggle = (tagId: string) => {
    selectedTagIds.value = selectedTagIds.value.includes(tagId)
      ? selectedTagIds.value.filter((i) => i !== tagId)
      : [...selectedTagIds.value, tagId]
  }

  const save = async () => {
    const song = target.value
    if (!song || saving.value) {
      return
    }
    saving.value = true
    errorMessage.value = null
    try {
      await $fetch(`/api/songs/${song.id}/tags`, {
        method: 'PUT',
        headers: await authHeaders(),
        body: { tagIds: selectedTagIds.value },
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
    target,
    allTags,
    selectedTagIds,
    loading,
    saving,
    errorMessage,
    open,
    close,
    toggle,
    save,
  }
}
