import { getMediaSource } from '../../../shared/mediaUrls.js';

export function getYouTubeEmbedUrl(input, origin) {
  const source = getMediaSource(input);
  if (source?.platform !== 'youtube') return null;
  const url = new URL(`https://www.youtube.com/embed/${source.externalId}`);
  url.searchParams.set('enablejsapi', '1');
  url.searchParams.set('playsinline', '1');
  if (origin) url.searchParams.set('origin', origin);
  return { src: url.href, height: 270 };
}
