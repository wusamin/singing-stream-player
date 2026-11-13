import type { Song } from './useSong'

// 編集モードで、複数の曲をまとめて操作するための選択状態
export const useSongSelection = (songs: Ref<Song[]>) => {
  const selectedIds = ref<string[]>([])
  // シフトクリックでの範囲選択の起点
  const anchorId = ref<string | null>(null)

  const isSelected = (songId: string) => selectedIds.value.includes(songId)

  const selectedSongs = computed(() =>
    songs.value.filter((song) => selectedIds.value.includes(song.id)),
  )

  const allSelected = computed(
    () =>
      songs.value.length > 0 &&
      selectedSongs.value.length === songs.value.length,
  )

  const someSelected = computed(
    () => selectedSongs.value.length > 0 && !allSelected.value,
  )

  // 見えていない曲までタグ付けされないよう、絞り込みで外れた曲は選択からも外す
  watch(songs, (newSongs) => {
    const visibleIds = new Set(newSongs.map((song) => song.id))
    selectedIds.value = selectedIds.value.filter((id) => visibleIds.has(id))
    if (anchorId.value && !visibleIds.has(anchorId.value)) {
      anchorId.value = null
    }
  })

  const toggle = (songId: string, withRange = false) => {
    const anchorIndex = anchorId.value
      ? songs.value.findIndex((song) => song.id === anchorId.value)
      : -1
    const index = songs.value.findIndex((song) => song.id === songId)

    if (withRange && anchorIndex >= 0 && index >= 0) {
      // 起点の行と同じ状態に範囲内をそろえる
      const shouldSelect = isSelected(anchorId.value!)
      const [from, to] =
        anchorIndex < index ? [anchorIndex, index] : [index, anchorIndex]
      const rangeIds = songs.value.slice(from, to + 1).map((song) => song.id)
      selectedIds.value = shouldSelect
        ? [...new Set([...selectedIds.value, ...rangeIds])]
        : selectedIds.value.filter((id) => !rangeIds.includes(id))
      return
    }

    selectedIds.value = isSelected(songId)
      ? selectedIds.value.filter((id) => id !== songId)
      : [...selectedIds.value, songId]
    anchorId.value = songId
  }

  const toggleAll = () => {
    selectedIds.value = allSelected.value
      ? []
      : songs.value.map((song) => song.id)
    anchorId.value = null
  }

  const clear = () => {
    selectedIds.value = []
    anchorId.value = null
  }

  return {
    selectedSongs,
    allSelected,
    someSelected,
    isSelected,
    toggle,
    toggleAll,
    clear,
  }
}
