import { useState } from 'react';
import { getMediaSource } from '../../../shared/mediaUrls.js';

const linkTypes = {
  YouTube: {
    id: 'youtube',
    hint: 'YouTube 영상 또는 재생목록의 링크를 붙여 넣으세요.',
    placeholder: 'https://www.youtube.com/playlist?list=…',
    error: 'YouTube 영상 또는 재생목록 페이지의 HTTPS 주소를 입력해 주세요.',
  },
  SoundCloud: {
    id: 'soundcloud',
    hint: 'SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.',
    placeholder: 'https://soundcloud.com/…',
    error: '트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.',
  },
};

export default function MediaLinkInput({ platform, onSelect, onEnqueue, onSave }) {
  const [input, setInput] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const link = linkTypes[platform];

  function handleSubmit(event) {
    event.preventDefault();
    const source = getMediaSource(input);
    const matchesPlatform = source?.platform === link.id;
    setAdded(false);
    setInvalid(!matchesPlatform);
    if (!matchesPlatform) return;

    const slug = source.sourceUrl.split('/').at(-1).replaceAll('-', ' ');
    const type = source.kind === 'playlist' ? '재생목록' : '영상';
    const title = source.platform === 'soundcloud' ? slug : `YouTube ${type} (${source.externalId})`;
    const track = { ...source, title, linkOnly: true };
    const action = event.nativeEvent.submitter?.value;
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
            setInput(event.target.value);
            setInvalid(false);
            setAdded(false);
          }}
        />
        <div className="link-actions">
          <button className="button-primary" type="submit">열기</button>
          <button className="button-secondary" type="submit" value="enqueue">대기열에 추가</button>
          <button className="button-secondary" type="submit" value="save">곡 저장</button>
        </div>
      </form>
      {invalid && (
        <p id="media-link-error" role="alert">
          {link.error}
        </p>
      )}
      {added && <p role="status">대기열에서 곡을 확인할 수 있어요.</p>}
      {platform === 'YouTube' && (
        <a className="media-link-discover" href="https://www.youtube.com/" target="_blank" rel="noopener">
          YouTube에서 찾기
        </a>
      )}
    </section>
  );
}
