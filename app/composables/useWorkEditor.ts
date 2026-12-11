import type { User } from 'firebase/auth'
import * as R from 'remeda'
import {
  normalizeSongText,
  songGroupKey,
  stripSongAnnotations,
} from '#shared/song-title'
import { devAuthHeaders } from './useDevAuthHeaders'
import type { Song, Work } from './useSong'
import { useDevApi } from './useSong'

export interface WorkWithCount extends Work {
  // その楽曲に紐付いている曲の数（private も含む全件）
  songCount: number
}

// existing: 既存の楽曲に紐付ける / create: 楽曲を作って紐付ける / unlink: 紐付けを外す
export type WorkChoice =
  | { kind: 'existing'; workId: string }
  | { kind: 'create' }
  | { kind: 'unlink' }

// 対象の曲の今の紐付け。全曲同じ楽曲ならその ID、全曲未紐付けなら null、ばらばらなら mixed
export type CurrentWork = string | null | 'mixed'

interface Option {
  currentUser: Ref<User | null>
  // 保存後に一覧を取り直す
  onSaved: () => Promise<void>
}

// 検索結果は多すぎても選べないので絞る
const RESULT_LIMIT = 50

// 曲を名寄せ先の楽曲に紐付ける。開発サーバーの API に書き込むためローカル専用
// 1 曲でも複数曲でも同じ仕組みで扱う
export const useWorkEditor = ({ currentUser, onSaved }: Option) => {
  // Storage から読んでいる場合は保存しても一覧に反映されないので、編集も出さない
  const canEdit = computed(() => useDevApi && currentUser.value !== null)

  const targets = ref<Song[]>([])
  const isOpen = computed(() => targets.value.length > 0)
  const allWorks = ref<WorkWithCount[]>([])
  const query = ref('')
  const choice = ref<WorkChoice | null>(null)
  // 新しく作る楽曲の正式表記
  const newTitle = ref('')
  const newArtist = ref('')
  const loading = ref(false)
  const saving = ref(false)
  const errorMessage = ref<string | null>(null)

  const authHeaders = () => devAuthHeaders(currentUser.value)

  const currentWork = computed((): CurrentWork => {
    const ids = R.unique(targets.value.map((song) => song.work?.id ?? null))
    return ids.length === 1 ? (ids[0] ?? null) : 'mixed'
  })

  // 同じキーの楽曲を先に、次に紐付いている曲が多い順に並べる
  const results = computed(() => {
    const normalized = normalizeSongText(query.value)
    const key = songGroupKey(query.value)
    const matched =
      query.value.trim() === ''
        ? allWorks.value
        : allWorks.value.filter(
            (work) =>
              normalizeSongText(work.title).includes(normalized) ||
              normalizeSongText(work.artist).includes(normalized),
          )
    return R.sortBy(
      matched,
      [(work) => (songGroupKey(work.title) === key ? 0 : 1), 'asc'],
      [(work) => work.songCount, 'desc'],
    ).slice(0, RESULT_LIMIT)
  })

  const open = async (songs: Song[]) => {
    const [first] = songs
    if (!first) {
      return
    }
    targets.value = songs
    allWorks.value = []
    choice.value = null
    errorMessage.value = null
    // 【アンコール】などの補足を除いた曲名で探し始める
    query.value = stripSongAnnotations(first.meta.title)
    newTitle.value = query.value
    newArtist.value = first.meta.artist.trim()
    loading.value = true
    try {
      // DB を直接変更していることもあるので毎回取り直す
      allWorks.value = await $fetch<WorkWithCount[]>('/api/works', {
        headers: await authHeaders(),
      })
    } catch (error) {
      console.error(error)
      errorMessage.value = '楽曲の一覧を取得できませんでした'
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

  const select = (value: WorkChoice) => {
    choice.value = value
  }

  // 今と同じ状態になる選択や、表記が空のままの新規作成は保存させない
  const canSave = computed(() => {
    const value = choice.value
    if (!value) {
      return false
    }
    switch (value.kind) {
      case 'existing':
        return currentWork.value !== value.workId
      case 'unlink':
        return currentWork.value !== null
      case 'create':
        return newTitle.value.trim() !== '' && newArtist.value.trim() !== ''
    }
  })

  const save = async () => {
    const value = choice.value
    if (!isOpen.value || saving.value || !value || !canSave.value) {
      return
    }
    saving.value = true
    errorMessage.value = null
    try {
      await $fetch('/api/songs/work', {
        method: 'POST',
        headers: await authHeaders(),
        body: {
          songIds: targets.value.map((song) => song.id),
          ...(value.kind === 'existing'
            ? { workId: value.workId }
            : value.kind === 'unlink'
              ? { workId: null }
              : {
                  create: {
                    title: newTitle.value.trim(),
                    artist: newArtist.value.trim(),
                  },
                }),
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
    currentWork,
    results,
    query,
    choice,
    newTitle,
    newArtist,
    loading,
    saving,
    canSave,
    errorMessage,
    open,
    close,
    select,
    save,
  }
}
