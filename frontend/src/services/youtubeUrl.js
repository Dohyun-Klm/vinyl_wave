import { getMediaSource } from '../../../shared/mediaUrls.js';

export function getYouTubeEmbedUrl(input) {
  const source = getMediaSource(input);
  if (source?.platform !== 'youtube') return null;
  return { src: `https://www.youtube.com/embed/${source.externalId}`, height: 225 };
}
