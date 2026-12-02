import { useState } from 'react';
import { getSoundCloudEmbedUrl } from '../services/soundCloudUrl';
import { getYouTubeEmbedUrl } from '../services/youtubeUrl';

const linkTypes = {
  YouTube: {
    getEmbed: getYouTubeEmbedUrl,
    hint: 'YouTube 영상 링크를 붙여 넣어 재생하세요.',
    placeholder: 'https://www.youtube.com/watch?v=…',
    error: 'YouTube 영상 페이지의 HTTPS 주소를 입력해 주세요.',
  },
  SoundCloud: {
    getEmbed: getSoundCloudEmbedUrl,
    hint: 'SoundCloud는 트랙 또는 플레이리스트 URL을 입력하여 재생할 수 있습니다.',
    placeholder: 'https://soundcloud.com/…',
    error: '트랙이나 플레이리스트 페이지의 https://soundcloud.com/ 주소를 입력해 주세요.',
  },
};

export default function MediaLinkInput({ platform }) {
  const [input, setInput] = useState('');
  const [embed, setEmbed] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const link = linkTypes[platform];

  function handleSubmit(event) {
    event.preventDefault();
    const nextEmbed = link.getEmbed(input);
    setInvalid(!nextEmbed);
    if (nextEmbed) setEmbed(nextEmbed);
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
          }}
        />
        <button className="playback-btn" type="submit">열기</button>
      </form>
      {invalid && (
        <p id="media-link-error" role="alert">
          {link.error}
        </p>
      )}
      {platform === 'YouTube' && (
        <a className="media-link-discover" href="https://www.youtube.com/" target="_blank" rel="noopener">
          YouTube에서 찾기
        </a>
      )}
      {embed && (
        <iframe
          className="media-embed"
          src={embed.src}
          title={`${platform} 플레이어`}
          width="100%"
          height={embed.height}
          allow="autoplay"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </section>
  );
}
