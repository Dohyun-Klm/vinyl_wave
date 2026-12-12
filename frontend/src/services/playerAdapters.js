const youtubeStates = { 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering' }
const youtubeErrors = {
  2: 'YouTube 영상 또는 재생목록 주소를 확인해 주세요.',
  5: 'YouTube에서 이 영상을 재생할 수 없어요.',
  100: '삭제되었거나 비공개인 YouTube 영상이에요.',
  101: '이 YouTube 영상은 외부 재생이 제한돼요.',
  150: '이 YouTube 영상은 외부 재생이 제한돼요.',
  153: 'YouTube에 사이트 정보를 전달하지 못했어요.',
}

const sdkPromises = new Map()

function loadSdk(platform) {
  const youtube = platform === 'youtube'
  const available = () => youtube ? window.YT?.Player : window.SC?.Widget
  const sdk = () => youtube ? window.YT : window.SC
  if (available()) return Promise.resolve(sdk())
  if (sdkPromises.has(platform)) return sdkPromises.get(platform)

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const previous = window.onYouTubeIframeAPIReady
    let settled = false
    const timer = setTimeout(fail, 10000)

    function settle() {
      settled = true
      clearTimeout(timer)
      if (youtube) window.onYouTubeIframeAPIReady = previous
      script.onload = null
      script.onerror = null
    }

    function ready() {
      if (settled || !available()) return
      settle()
      resolve(sdk())
    }

    function fail() {
      if (settled) return
      settle()
      script.remove()
      reject(new Error('Official player SDK unavailable'))
    }

    if (youtube) {
      window.onYouTubeIframeAPIReady = () => {
        ready()
        previous?.()
      }
    }
    script.src = youtube ? 'https://www.youtube.com/iframe_api' : 'https://w.soundcloud.com/player/api.js'
    script.onload = ready
    script.onerror = fail
    document.head.append(script)
  }).catch(error => {
    sdkPromises.delete(platform)
    throw error
  })

  sdkPromises.set(platform, promise)
  return promise
}

export function connectYouTube(YT, iframe, playlist, emit, readPlaylist = false) {
  let connected = true
  let timer
  let playlistRead = false
  const publish = player => emit('sample', {
    position: player.getCurrentTime(),
    duration: player.getDuration(),
    volume: player.isMuted() ? 0 : player.getVolume(),
  })

  function publishPlaylist(player) {
    if (playlistRead) return true
    const ids = player.getPlaylist()
    if (!ids?.length) return false
    playlistRead = true
    clearInterval(timer)
    emit('playlist', ids)
    return true
  }

  const player = new YT.Player(iframe, {
    events: {
      onReady({ target }) {
        if (!connected || timer) return
        if (readPlaylist) {
          if (!publishPlaylist(target)) timer = setInterval(() => publishPlaylist(target), 250)
          return
        }
        emit('ready', {
          play: () => target.playVideo(),
          pause: () => target.pauseVideo(),
          seek: seconds => target.seekTo(seconds, true),
          setVolume(value) {
            target.setVolume(value)
            if (value > 0 && target.isMuted()) target.unMute()
          },
        })
        publish(target)
        timer = setInterval(() => publish(target), 500)
      },
      onStateChange({ data, target }) {
        if (readPlaylist) {
          if (connected) publishPlaylist(target)
          return
        }
        if (connected && youtubeStates[data]) {
          if (timer) publish(target)
          if (data === 0 && playlist) {
            const count = target.getPlaylist()?.length
            const index = target.getPlaylistIndex()
            if (!count || !Number.isInteger(index) || index < 0 || index >= count) {
              emit('playlist-unknown')
              return
            }
            // YouTube advances within its list. The app queue advances only at the end of the list.
            emit(index === count - 1 ? 'ended' : 'buffering')
            return
          }
          emit(youtubeStates[data])
        }
      },
      onAutoplayBlocked: () => emit('blocked'),
      onError({ data, target }) {
        if (!connected || (readPlaylist && publishPlaylist(target))) return
        emit('error', {
          message: youtubeErrors[data] || 'YouTube 플레이어에서 오류가 발생했어요.',
          skip: data !== 153,
        })
      },
    },
  })

  return () => {
    connected = false
    clearInterval(timer)
    player.destroy()
  }
}

function soundCloudArtwork(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.endsWith('.sndcdn.com') ? url.href : undefined
  } catch {
    return undefined
  }
}

export function connectSoundCloud(widget, events, playlist, emit) {
  let connected = true
  let soundIndex
  let soundCount
  let soundVersion = 0
  let lastPosition

  function readSound() {
    const version = ++soundVersion
    soundIndex = undefined
    function latest(callback) {
      return value => {
        if (connected && version === soundVersion) callback(value)
      }
    }
    if (playlist) widget.getCurrentSoundIndex(latest(index => { soundIndex = index }))
    widget.getDuration(latest(ms => emit('sample', { duration: ms / 1000 })))
    widget.getCurrentSound(latest(sound => {
      emit('metadata', {
        title: sound?.title,
        artist: sound?.user?.username,
        artworkUrl: soundCloudArtwork(sound?.artwork_url),
        playlist,
      })
    }))
  }

  function progress(data) {
    if (!Number.isFinite(data?.currentPosition)) return
    const position = Math.floor(data.currentPosition / 250) / 4
    if (position === lastPosition) return
    lastPosition = position
    emit('sample', { position })
  }

  const listeners = {
    [events.READY]: () => {
      if (playlist) widget.getSounds(sounds => { soundCount = sounds?.length })
      widget.getVolume(volume => emit('sample', { volume }))
      readSound()
      emit('ready', {
        play: () => widget.play(),
        pause: () => widget.pause(),
        seek: seconds => widget.seekTo(seconds * 1000),
        setVolume: value => widget.setVolume(value),
      })
    },
    [events.PLAY]: data => {
      readSound()
      progress(data)
      emit('playing')
    },
    [events.PAUSE]: () => emit('paused'),
    [events.PLAY_PROGRESS]: progress,
    [events.SEEK]: progress,
    [events.FINISH]: data => {
      progress(data)
      // The widget owns its internal playlist. Advance the app queue only at its confirmed tail.
      if (!playlist || (soundCount > 0 && soundIndex === soundCount - 1)) {
        emit('ended')
      } else if (!soundCount || !Number.isInteger(soundIndex)) {
        emit('playlist-unknown')
      } else {
        emit('buffering')
      }
    },
    [events.ERROR]: () => emit('error', {
      message: 'SoundCloud에서 이 음원을 열 수 없어요. 삭제·비공개 또는 임베드 제한을 확인해 주세요.',
      skip: true,
    }),
  }

  for (const [event, listener] of Object.entries(listeners)) widget.bind(event, listener)
  return () => {
    connected = false
    for (const event of Object.keys(listeners)) widget.unbind(event)
  }
}

function readSoundCloudPlaylist(widget, events, emit) {
  let connected = true
  widget.bind(events.READY, () => widget.getSounds(sounds => {
    if (connected) emit('playlist', sounds)
  }))
  widget.bind(events.ERROR, () => emit('error', { message: 'SoundCloud 수록곡을 불러오지 못했어요.' }))
  return () => {
    connected = false
    widget.unbind(events.READY)
    widget.unbind(events.ERROR)
  }
}

export function connectOfficialPlayer(platform, iframe, playlist, onEvent, readPlaylist = false) {
  let connected = true
  let disconnect
  const emit = (event, payload) => {
    if (connected) onEvent(event, payload)
  }
  loadSdk(platform).then(sdk => {
    if (!connected) return
    if (platform === 'youtube') disconnect = connectYouTube(sdk, iframe, playlist, emit, readPlaylist)
    else {
      const widget = sdk.Widget(iframe)
      disconnect = readPlaylist
        ? readSoundCloudPlaylist(widget, sdk.Widget.Events, emit)
        : connectSoundCloud(widget, sdk.Widget.Events, playlist, emit)
    }
  }).catch(() => emit('connection'))
  return () => {
    connected = false
    disconnect?.()
  }
}
