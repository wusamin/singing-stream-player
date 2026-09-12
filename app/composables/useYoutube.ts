interface Option {
  initialVideoId: string
  startSeconds: number
}

type PlayerState =
  | 'UNSTARTED'
  | 'ENDED'
  | 'PLAYING'
  | 'PAUSED'
  | 'BUFFERING'
  | 'CUED'
  | 'UNKNOWN'

export const useYoutube = (option?: Partial<Option>) => {
  const video = ref<HTMLElement>()
  const { onLoaded } = useScriptYouTubePlayer({})

  const player = ref<YT.Player | null>(null)
  const onStateChangeCallback = ref<
    ((event: YT.OnStateChangeEvent) => void) | null
  >(null)
  const volume = ref<number>(100)
  const isMuted = ref<boolean>(false)
  let volumePollInterval: number | undefined

  // プレーヤー側で音量が変更された場合（YouTube純正UIの操作等）にも追従させる
  const syncVolumeState = () => {
    if (!player.value) return
    const currentVolume = player.value.getVolume()
    if (typeof currentVolume === 'number' && currentVolume !== volume.value) {
      volume.value = currentVolume
    }
    const currentMuted = player.value.isMuted()
    if (currentMuted !== isMuted.value) {
      isMuted.value = currentMuted
    }
  }

  onUnmounted(() => {
    clearInterval(volumePollInterval)
  })

  onLoaded(async (instance) => {
    // なんかタイムアウトを入れるとうまくいくが、実際に何がどうなってるかはよくわからない
    setTimeout(async () => {
      const YouTube = await instance.YT

      const PlayerConstructor = YouTube.Player as unknown as typeof YT.Player
      if (PlayerConstructor) {
        const p = new PlayerConstructor(video.value!, {
          playerVars: {
            fs: 0,
            iv_load_policy: 3,
          },
        })
        p.addEventListener('onStateChange', (event) => {
          setState()
          syncVolumeState()
          // コールバックが設定されていれば呼び出す
          if (onStateChangeCallback.value) {
            onStateChangeCallback.value(event)
          }
        })
        p.addEventListener('onReady', () => {
          syncVolumeState()
        })

        player.value = p
        volumePollInterval = window.setInterval(syncVolumeState, 500)
        if (option?.initialVideoId) {
          setTimeout(() => {
            p.cueVideoByUrl(
              `http://www.youtube.com/v/${option.initialVideoId}?version=3`,
              option?.startSeconds || 0,
            )
          }, 500)
        }
      }
    }, 100)
  })

  const play = () => {
    player.value?.playVideo()
  }

  const load = (videoId: string, startSeconds: number | null) => {
    player.value?.loadVideoById(videoId, startSeconds ?? 0)
  }

  const loadByUrl = (url: string, startSeconds: number | null) => {
    player.value?.loadVideoByUrl(url, startSeconds ?? 0)
  }

  const seekTo = (seconds: number) => {
    player.value?.seekTo(seconds, true)
  }

  const pause = async () => {
    if (
      player.value?.getPlayerState() === YT.PlayerState.PAUSED ||
      player.value?.getPlayerState() === YT.PlayerState.UNSTARTED
    ) {
      player.value?.playVideo()
      return
    }
    if (player.value?.getPlayerState() === YT.PlayerState.PLAYING) {
      player.value?.pauseVideo()
      return
    }
    if (player.value?.getPlayerState() === YT.PlayerState.CUED) {
      player.value?.playVideo()
    }
  }

  const setVolume = (value: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(value)))
    volume.value = clamped
    player.value?.setVolume(clamped)
    if (clamped === 0) {
      isMuted.value = true
      player.value?.mute()
    } else if (isMuted.value) {
      isMuted.value = false
      player.value?.unMute()
    }
  }

  const toggleMute = () => {
    if (isMuted.value) {
      isMuted.value = false
      player.value?.unMute()
      return
    }
    isMuted.value = true
    player.value?.mute()
  }

  const state = ref<PlayerState>('UNSTARTED')

  const setState = () => {
    const playerState = player.value?.getPlayerState()

    switch (playerState) {
      case YT.PlayerState.UNSTARTED:
        state.value = 'UNSTARTED'
        return
      case YT.PlayerState.ENDED:
        state.value = 'ENDED'
        return
      case YT.PlayerState.PLAYING:
        state.value = 'PLAYING'
        return
      case YT.PlayerState.PAUSED:
        state.value = 'PAUSED'
        return
      case YT.PlayerState.BUFFERING:
        state.value = 'BUFFERING'
        return
      case YT.PlayerState.CUED:
        state.value = 'CUED'
        return
      default:
        state.value = 'UNKNOWN'
        return
    }
  }

  // コールバックを設定するメソッド
  const setOnStateChange = (
    callback: (event: YT.OnStateChangeEvent) => void,
  ) => {
    onStateChangeCallback.value = callback
  }

  return {
    video,
    play,
    pause,
    load,
    loadByUrl,
    seekTo,
    setOnStateChange,
    state,
    volume,
    isMuted,
    setVolume,
    toggleMute,
  }
}
