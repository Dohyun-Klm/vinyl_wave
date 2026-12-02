import { getMediaSource } from '../../../shared/mediaUrls.js';

export function getSoundCloudEmbedUrl(input) {
  const source = getMediaSource(input);
  if (source?.platform !== 'soundcloud') return null;

  const embedUrl = new URL('https://w.soundcloud.com/player/');
  embedUrl.searchParams.set('url', source.sourceUrl);
  return { src: embedUrl.href, height: source.kind === 'playlist' ? 450 : 166 };
}
