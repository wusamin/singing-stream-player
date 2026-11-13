import * as R from 'remeda'
import type { Song } from './useSong'

export const formatPlayingTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const usePlayingTime = () => {
  const intervalId = ref<number | undefined>(undefined)
  const elapsedSeconds = ref<number>(0)
  const playingTimeText = computed(() =>
    formatPlayingTime(elapsedSeconds.value),
  )
  const updatePlayingTime = () => {
    elapsedSeconds.value += 1
  }
  const clear = () => {
    elapsedSeconds.value = 0
    stop()
    intervalId.value = undefined
  }

  const start = () => {
    intervalId.value = window.setInterval(updatePlayingTime, 1000)
  }

  const stop = () => clearInterval(intervalId.value)

  const setPlayingTime = (time: number) => {
    elapsedSeconds.value = time
  }

  return {
    playingTimeText,
    clear,
    start,
    stop,
    setPlayingTime,
    elapsedSeconds,
  }
}

export const usePlayer = (songs: Song[]) => {
  const {
    video,
    state,
    load,
    pause,
    setOnStateChange,
    loadByUrl,
    seekTo,
    volume,
    isMuted,
    setVolume,
    toggleMute,
  } = useYoutube({
    initialVideoId: songs[0]?.video.id,
    startSeconds: songs[0]?.startAt ?? undefined,
  })

  const playlist = ref<Song[]>(songs)
  // シャッフルに関連して元のデータが必要なため。
  const songsRef = ref<Song[]>(songs)
  // シャッフル状態を管理
  const isShuffleEnabled = ref<boolean>(false)

  const setPlaylist = async (_playlist: Song[], loadVideo: boolean) => {
    songsRef.value = _playlist
    // シャッフルが有効な場合はシャッフルしたプレイリストをセット
    playlist.value = isShuffleEnabled.value ? R.shuffle(_playlist) : _playlist
    if (loadVideo) {
      const v = playlist.value[0]
      if (!v) {
        return
      }
      loadByUrl(`http://www.youtube.com/v/${v.video.id}?version=3`, v.startAt)
    }
  }

  // 絞り込み条件の変更に追従させる。再生中の曲は止めず、次の曲から新しい一覧に従う
  // 再生中の曲が一覧から外れた場合、next は新しい一覧の先頭から再生する
  const syncPlaylist = (_playlist: Song[]) => {
    songsRef.value = _playlist
    if (!isShuffleEnabled.value) {
      playlist.value = _playlist
      return
    }
    // シャッフル中は再生中の曲を先頭に残し、残りをシャッフルする（shufflePlaylist と同じ並べ方）
    const current = nowPlaying.value
    const isCurrentIncluded =
      current !== null && _playlist.some((s) => s.id === current.id)
    playlist.value = isCurrentIncluded
      ? [
          current,
          ...R.pipe(
            _playlist,
            R.filter((s) => s.id !== current.id),
            R.shuffle(),
          ),
        ]
      : R.shuffle(_playlist)
  }

  const {
    playingTimeText,
    start: startPlayingText,
    stop: stopPlayingText,
    clear: clearPlayingText,
    setPlayingTime,
    elapsedSeconds,
  } = usePlayingTime()
  // 次の曲に飛ぶ処理をこれで無理やり実行する
  const timeoutId = ref<number | undefined>(undefined)
  const nowPlaying = ref<Song | null>(null)
  const playingTime = computed(() => {
    if (!nowPlaying.value) {
      return null
    }
    const totalTimeSeconds = nowPlaying.value.endAt - nowPlaying.value.startAt

    return {
      totalTime: formatPlayingTime(totalTimeSeconds),
      totalSeconds: totalTimeSeconds,
    }
  })

  // プレーヤーが止まった時に次の曲に飛ぶための処理を再実行させたいので、refで処理自体を保持する
  const timeoutHandler = ref<(() => void) | null>(null)

  setOnStateChange((event) => {
    // ポーズした時は時間がずれるのでクリアする
    if (event.data === YT.PlayerState.PAUSED) {
      clearTimeout(timeoutId.value)
      stopPlayingText()
      return
    }

    if (event.data === YT.PlayerState.PLAYING) {
      if (nowPlaying.value === null) {
        // 同じビデオは複数存在するが、nowPlayingがnullかつ、プレイリスト以外から再生する場合は1曲目が選ばれているはずなので、ここでは問題ない
        const playingVideo = playlist.value.find(
          (v) => v.video.id === event.target.getVideoData().video_id,
        )
        if (!playingVideo) {
          console.error(
            '再生された曲がプレイリスト内に存在しません',
            event.target.getVideoData().video_id,
          )
          return
        }
        nowPlaying.value = playingVideo
      }

      clearTimeout(timeoutId.value)
      const currentTime = event.target.getCurrentTime()

      if (
        nowPlaying.value.endAt < currentTime ||
        timeoutHandler.value === null
      ) {
        return
      }
      timeoutId.value = window.setTimeout(
        timeoutHandler.value,
        (nowPlaying.value.endAt - currentTime) * 1000,
      )
      setPlayingTime(Math.round(currentTime - nowPlaying.value.startAt))
      stopPlayingText()
      startPlayingText()
    }
  })

  const next = () => {
    if (!nowPlaying.value) {
      return
    }
    const currentIndex = playlist.value.findIndex(
      (song) => song.id === nowPlaying.value?.id,
    )

    const nextIndex = currentIndex + 1

    if (playlist.value.length <= nextIndex) {
      stop()
      clearPlayingText()

      return
    }

    start({ startIndex: nextIndex })
  }

  const prev = () => {
    if (!nowPlaying.value) {
      return
    }

    const currentIndex = playlist.value.findIndex(
      (song) => song.id === nowPlaying.value?.id,
    )

    // 絞り込みで再生中の曲がプレイリストから外れている場合は、前の曲が定まらないので頭出しだけする
    if (currentIndex < 0) {
      seek(0)
      return
    }

    if (3 < elapsedSeconds.value) {
      start({ startIndex: currentIndex })
      return
    }

    const prevIndex = currentIndex - 1

    if (prevIndex < 0) {
      stop()
      clearPlayingText()
      return
    }

    start({ startIndex: prevIndex })
  }

  const seek = (seconds: number) => {
    if (!nowPlaying.value) {
      return
    }

    const totalSeconds = nowPlaying.value.endAt - nowPlaying.value.startAt
    const clamped = Math.min(Math.max(0, Math.round(seconds)), totalSeconds)

    seekTo(nowPlaying.value.startAt + clamped)
    setPlayingTime(clamped)

    // 次の曲に飛ぶタイマーはシーク後の残り時間で貼り直す。停止中は再生再開時に貼られるので不要
    clearTimeout(timeoutId.value)
    if (
      timeoutHandler.value &&
      (state.value === 'PLAYING' || state.value === 'BUFFERING')
    ) {
      timeoutId.value = window.setTimeout(
        timeoutHandler.value,
        (totalSeconds - clamped) * 1000,
      )
    }
  }

  const playShuffle = () => {
    isShuffleEnabled.value = true
    start({
      startIndex: 0,
      playlist: R.shuffle(playlist.value),
    })
  }

  const shufflePlaylist = () => {
    isShuffleEnabled.value = true
    if (nowPlaying.value === null) {
      playlist.value = R.shuffle(playlist.value)
      return
    }

    playlist.value = [
      nowPlaying.value,
      ...R.pipe(
        playlist.value,
        R.filter((s) => s.id !== nowPlaying.value!.id),
        R.shuffle(),
      ),
    ]
  }

  const unshufflePlaylist = () => {
    isShuffleEnabled.value = false
    playlist.value = [...songsRef.value]
  }

  // playlistの並びが変更されている場合はシャッフルされている
  const isShuffled = computed(
    () =>
      !R.isShallowEqual(
        songsRef.value.map((s) => s.id),
        playlist.value.map((s) => s.id),
      ),
  )

  const start = (
    option?: Partial<{
      startIndex: number
      playlist: Song[]
    }>,
  ) => {
    clearTimeout(timeoutId.value)
    clearPlayingText()
    timeoutHandler.value = null
    // 指定がない場合は0からスタート
    const index = option?.startIndex ?? 0

    if (option?.playlist) {
      songsRef.value = option.playlist
      playlist.value = option.playlist
    }

    if (playlist.value.length < index - 1) {
      return
    }

    const song = playlist.value[index]

    if (!song) {
      console.error('song is undefined')
      return
    }

    load(song.video.id, song.startAt)
    nowPlaying.value = song

    if (!window) {
      throw new Error('window is undefined')
    }

    timeoutHandler.value = () => {
      const nowIndex = playlist.value.findIndex(
        (p) => p.id === nowPlaying.value?.id,
      )
      if (playlist.value.length - 1 === nowIndex) {
        stop()
        return
      }
      start({ startIndex: nowIndex + 1 })
    }

    timeoutId.value = window.setTimeout(
      timeoutHandler.value,
      (nowPlaying.value.endAt - nowPlaying.value.startAt) * 1000,
    )
  }

  // PiP用のCanvas/Video要素（遅延初期化）
  let pipVideo: HTMLVideoElement | null = null
  let pipCanvas: HTMLCanvasElement | null = null

  const drawPipCanvas = () => {
    if (!pipCanvas) return
    const ctx = pipCanvas.getContext('2d')
    if (!ctx) return

    const w = pipCanvas.width
    const h = pipCanvas.height
    const song = nowPlaying.value

    // 背景
    ctx.fillStyle = '#1e1e2e'
    ctx.fillRect(0, 0, w, h)

    // アクセントバー
    ctx.fillStyle = '#d86b98'
    ctx.fillRect(0, 0, w, 3)

    if (!song) {
      ctx.fillStyle = '#888888'
      ctx.font = '20px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('再生中の曲はありません', w / 2, h / 2)
      return
    }

    // 曲名
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px "Noto Sans JP", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(song.meta.title, w / 2, h / 2 - 16, w - 32)

    // アーティスト
    ctx.fillStyle = '#a0a0b0'
    ctx.font = '18px "Noto Sans JP", sans-serif'
    ctx.fillText(song.meta.artist, w / 2, h / 2 + 16, w - 32)
  }

  const setupMediaSession = () => {
    if (!('mediaSession' in navigator) || !nowPlaying.value) return

    navigator.mediaSession.metadata = new MediaMetadata({
      title: nowPlaying.value.meta.title,
      artist: nowPlaying.value.meta.artist,
    })
    navigator.mediaSession.setActionHandler('play', () => {
      if (state.value !== 'PLAYING') pause()
    })
    navigator.mediaSession.setActionHandler('pause', () => {
      if (state.value === 'PLAYING') pause()
    })
    navigator.mediaSession.setActionHandler('nexttrack', () => next())
    navigator.mediaSession.setActionHandler('previoustrack', () => prev())
  }

  const requestPictureInPicture = async () => {
    if (!document.pictureInPictureEnabled) {
      console.warn('PiP is not supported in this browser')
      return
    }

    // PiP中なら解除
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture()
      return
    }

    // Canvas作成
    if (!pipCanvas) {
      pipCanvas = document.createElement('canvas')
      pipCanvas.width = 400
      pipCanvas.height = 225
    }
    drawPipCanvas()

    // Video作成（DOMに追加して非表示にする）
    if (!pipVideo) {
      pipVideo = document.createElement('video')
      pipVideo.muted = true
      pipVideo.playsInline = true
      pipVideo.style.cssText =
        'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;top:0;left:0;'
      document.body.appendChild(pipVideo)

      pipVideo.addEventListener('leavepictureinpicture', () => {
        pipVideo?.pause()
      })
    }

    const stream = pipCanvas.captureStream(1)
    pipVideo.srcObject = stream
    await pipVideo.play()

    try {
      await pipVideo.requestPictureInPicture()
    } catch (e) {
      console.error('PiP request failed:', e)
      return
    }

    setupMediaSession()
  }

  // 曲が変わったらPiPのCanvasとMediaSessionを更新
  watch(nowPlaying, () => {
    if (document.pictureInPictureElement) {
      drawPipCanvas()
      setupMediaSession()
    }
  })

  return {
    start,
    next,
    prev,
    pause,
    nowPlaying,
    video,
    playingTime,
    playingTimeText,
    playerState: state,
    setPlaylist,
    syncPlaylist,
    playShuffle,
    isShuffled,
    shufflePlaylist,
    unshufflePlaylist,
    requestPictureInPicture,
    volume,
    isMuted,
    setVolume,
    toggleMute,
    seek,
    elapsedSeconds,
  }
}
