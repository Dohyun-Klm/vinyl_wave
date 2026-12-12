import { useEffect, useRef, useState } from 'react';
import { getMediaSource } from '../../../shared/mediaUrls.js';
import { youtubePlaylistTracks } from '../services/youtubePlaylist';
import OfficialPlayer from './OfficialPlayer';
import TrackList from './TrackList';

const linkTypes = {
  YouTube: {
    id: 'youtube',
    hint: 'YouTube 영상 또는 재생목록의 링크를 붙여 넣으세요.',
    placeholder: 'https://www.youtube.com/playlist?list=…',
    error: 'YouTube 영상 또는 재생목록 페이지의 HTTPS 주소를 입력해 주세요.',
    discoverUrl: 'https://www.youtube.com/',
    discoverLabel: 'YouTube에서 찾기',
  },
  SoundCloud: {
    id: 'soundcloud',
    hint: 'SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.',
    placeholder: 'https://soundcloud.com/…',
    error: '트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.',
    discoverUrl: 'https://soundcloud.com/',
    discoverLabel: '사운드클라우드에서 찾아보기',
  },
};

export default function MediaLinkInput({ platform, onSelect, onEnqueue, onSave, onImportPlaylist }) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const [loading, setLoading] = useState(null);
  const [readError, setReadError] = useState('');
  const [playlist, setPlaylist] = useState(null);
  const tracks = playlist?.tracks ?? [];
  const [linkTarget, setLinkTarget] = useState('playlist');
  const request = useRef(null);
  const link = linkTypes[platform];
  const source = getMediaSource(input);
  const playlistSource = link.id === 'youtube' && source?.platform === 'youtube' && source.kind === 'track'
    ? getMediaSource(input, { preferPlaylist: true }) : null;
  const hasBoth = playlistSource?.kind === 'playlist';

  useEffect(() => () => request.current?.controller.abort(), []);

  function cancelImport() {
    request.current?.controller.abort();
    request.current = null;
    setLoading(null);
  }

  async function receivePlaylist(_id, type, payload) {
    const pending = request.current;
    if (!pending) return;
    if (type === 'connection' || type === 'error') {
      cancelImport();
      setReadError(payload?.message ?? 'YouTube 재생목록을 불러오지 못했어요. 링크를 확인하고 다시 시도해 주세요.');
      return;
    }
    if (type !== 'playlist') return;

    const { controller, frame, action } = pending;
    const songs = await youtubePlaylistTracks(payload, frame.url, controller.signal);
    if (controller.signal.aborted) return;
    cancelImport();
    if (!songs.length) {
      setReadError('이 재생목록에서 불러올 수 있는 곡이 없어요.');
      return;
    }
    if (action === 'save') setPlaylist({ url: frame.url, tracks: songs });
    else {
      onImportPlaylist(songs, action !== 'enqueue');
      if (action === 'enqueue') setAdded(true);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (request.current) return;
    const selected = hasBoth && linkTarget === 'playlist' ? playlistSource : source;
    const matchesPlatform = selected?.platform === link.id;
    setAdded(false);
    setInvalid(!matchesPlatform);
    setReadError('');
    setPlaylist(null);
    if (!matchesPlatform) return;

    const action = event.nativeEvent.submitter?.value || 'enqueue';
    if (selected.platform === 'youtube' && selected.kind === 'playlist') {
      const frame = { id: 'playlist-import', platform: selected.platform, url: selected.sourceUrl };
      request.current = { controller: new AbortController(), frame, action };
      setLoading(frame);
      return;
    }

    const slug = selected.sourceUrl.split('/').at(-1).replaceAll('-', ' ');
    const type = selected.kind === 'playlist' ? '재생목록' : '영상';
    const title = selected.platform === 'soundcloud' ? slug : `YouTube ${type} (${selected.externalId})`;
    const track = { ...selected, title, linkOnly: true };
    if (action === 'enqueue') {
      onEnqueue(track);
      setAdded(true);
    } else if (action === 'save') {
      onSave(track);
    } else {
      onSelect(track);
    }
  }

  return (
    <section className="media-link">
      <p id="media-link-hint">{link.hint}</p>
      <form className="link-form" onSubmit={handleSubmit} noValidate>
        <input
          type="url"
          className="link-input"
          aria-label={`${platform} URL`}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'media-link-hint media-link-error' : 'media-link-hint'}
          placeholder={link.placeholder}
          required
          value={input}
          onChange={(event) => {
            cancelImport();
            setInput(event.target.value);
            setLinkTarget('playlist');
            setInvalid(false);
            setAdded(false);
            setReadError('');
            setPlaylist(null);
          }}
        />
        {hasBoth && <label className="collection-select">가져올 범위
          <select value={linkTarget} disabled={Boolean(loading)} onChange={event => {
            setLinkTarget(event.target.value);
            setAdded(false);
            setReadError('');
            setPlaylist(null);
          }}>
            <option value="playlist">앨범·재생목록 전체</option>
            <option value="track">이 곡만</option>
          </select>
        </label>}
        <div className="link-actions">
          <button className="button-secondary" type="submit" value="enqueue" aria-disabled={Boolean(loading) || undefined}>끝에 추가</button>
          <button className="button-primary" type="submit" value="play" aria-disabled={Boolean(loading) || undefined}>새로 재생</button>
          <button className="button-secondary" type="submit" value="save" aria-disabled={Boolean(loading) || undefined}>곡 저장</button>
        </div>
      </form>
      {invalid && (
        <p id="media-link-error" role="alert">
          {link.error}
        </p>
      )}
      {loading && (
        <div className="official-playback playlist-preview">
          <p role="status">YouTube 수록곡을 불러오는 중…</p>
          <OfficialPlayer frame={loading} onEvent={receivePlaylist} readPlaylist />
        </div>
      )}
      {readError && <p role="alert">{readError}</p>}
      {added && <p role="status">대기열에서 곡을 확인할 수 있어요.</p>}
      {tracks.length > 0 && (
        <div className="collection-panel">
          <div className="collection-actions">
            <p role="status">수록곡 {tracks.length}곡</p>
            {tracks.length <= 100 &&
              <button type="button" className="button-primary" onClick={() => onSave(playlist)}>앨범 한 번에 저장</button>}
          </div>
          {tracks.length > 100 && <p>재생목록에는 최대 100곡을 저장할 수 있어요. 아래에서 곡을 골라 주세요.</p>}
          <TrackList tracks={tracks} onSelect={onSelect} onEnqueue={onEnqueue} onSave={onSave} />
        </div>
      )}
      <a className="media-link-discover" href={link.discoverUrl} target="_blank" rel="noopener">
        {link.discoverLabel}
      </a>
    </section>
  );
}
