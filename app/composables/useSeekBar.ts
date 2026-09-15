import { formatPlayingTime } from './usePlayer'

export const useSeekBar = ({
  totalSeconds,
  elapsedSeconds,
  seek,
}: {
  totalSeconds: MaybeRefOrGetter<number | undefined>
  elapsedSeconds: MaybeRefOrGetter<number>
  seek: (seconds: number) => void
}) => {
  const playedRatio = computed(() => {
    const total = toValue(totalSeconds)
    if (!total) {
      return 0
    }
    return Math.min(100, (toValue(elapsedSeconds) / total) * 100)
  })

  const seekSecondsFromEvent = (event: MouseEvent) => {
    const total = toValue(totalSeconds)
    if (!total) {
      return null
    }
    const bar = event.currentTarget as HTMLElement
    const rect = bar.getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    return Math.min(Math.max(0, Math.round(ratio * total)), total)
  }

  const seekPreviewSeconds = ref<number | null>(null)

  const seekTitle = computed(() =>
    seekPreviewSeconds.value === null
      ? ''
      : formatPlayingTime(seekPreviewSeconds.value),
  )

  const seekByClick = (event: MouseEvent) => {
    const seconds = seekSecondsFromEvent(event)
    if (seconds === null) {
      return
    }
    seek(seconds)
  }

  const updateSeekPreview = (event: MouseEvent) => {
    seekPreviewSeconds.value = seekSecondsFromEvent(event)
  }

  const clearSeekPreview = () => {
    seekPreviewSeconds.value = null
  }

  return {
    playedRatio,
    seekTitle,
    seekByClick,
    updateSeekPreview,
    clearSeekPreview,
  }
}
