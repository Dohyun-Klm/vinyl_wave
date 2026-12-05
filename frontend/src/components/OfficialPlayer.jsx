import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import { getYouTubeEmbedUrl } from '../services/youtubeUrl'
import { getSoundCloudEmbedUrl } from '../services/soundCloudUrl'
import { connectOfficialPlayer } from '../services/playerAdapters'
import { platformNames } from '../services/playerState'
import { getMediaSource } from '../../../shared/mediaUrls.js'

export default function OfficialPlayer({ frame, onEvent, readPlaylist = false }) {
  const host = useRef(null)
  const publish = useEffectEvent(onEvent)

  useLayoutEffect(() => {
    const { id, platform, url } = frame
    const embed = platform === 'youtube' ? getYouTubeEmbedUrl(url, window.location.origin) : getSoundCloudEmbedUrl(url)
    if (!embed) {
      publish(id, 'error', { message: '재생할 수 있는 주소가 아니에요.', skip: true })
      return
    }

    // The SDK owns the iframe; React owns only its container.
    const iframe = document.createElement('iframe')
    iframe.id = `official-player-${id}`
    iframe.title = `${platformNames[platform]} 플레이어`
    iframe.height = embed.height
    iframe.allow = 'autoplay'
    iframe.allowFullscreen = true
    iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    iframe.src = embed.src
    host.current.append(iframe)

    const hidden = () => publish(id, 'hidden', document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.intersectionRatio > .5
      publish(id, 'visible', visible)
    }, { threshold: [.51] })
    if (!readPlaylist) {
      document.addEventListener('visibilitychange', hidden)
      hidden()
      observer.observe(iframe)
    }

    const timer = setTimeout(() => publish(id, 'connection'), 15000)
    const playlist = getMediaSource(url)?.kind === 'playlist'
    const disconnect = connectOfficialPlayer(platform, iframe, playlist, (type, payload) => {
      if (['ready', 'connection', 'error', 'playlist'].includes(type)) clearTimeout(timer)
      publish(id, type, payload)
    }, readPlaylist)

    return () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', hidden)
      disconnect()
      iframe.remove()
    }
  }, [frame, readPlaylist])

  return <div className="official-frame" ref={host} />
}
