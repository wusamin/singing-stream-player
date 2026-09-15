export const useVolumeBar = ({
  volume,
  isMuted,
  setVolume,
}: {
  volume: MaybeRefOrGetter<number>
  isMuted: MaybeRefOrGetter<boolean>
  setVolume: (volume: number) => void
}) => {
  const volumeRatio = computed(() =>
    toValue(isMuted) ? 0 : toValue(volume),
  )

  const volumeIcon = computed(() => {
    if (toValue(isMuted) || toValue(volume) === 0) {
      return 'material-symbols:volume-off'
    }
    return toValue(volume) < 50
      ? 'material-symbols:volume-down'
      : 'material-symbols:volume-up'
  })

  const adjustVolume = (event: WheelEvent) => {
    const step = 5
    setVolume(toValue(volume) + (event.deltaY < 0 ? step : -step))
  }

  const setVolumeByClick = (event: MouseEvent) => {
    const bar = event.currentTarget as HTMLElement
    const rect = bar.getBoundingClientRect()
    const ratio = (event.clientX - rect.left) / rect.width
    setVolume(ratio * 100)
  }

  return {
    volumeRatio,
    volumeIcon,
    adjustVolume,
    setVolumeByClick,
  }
}
