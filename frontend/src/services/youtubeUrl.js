const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const videoIdPattern = /^[\w-]{11}$/;
const videoPathPattern = /^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/;
const shortPathPattern = /^\/([\w-]{11})\/?$/;

export function getYouTubeEmbedUrl(input) {
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

  let videoId;
  if (url.hostname === 'youtu.be') {
    videoId = shortPathPattern.exec(url.pathname)?.[1];
  } else if (youtubeHosts.has(url.hostname)) {
    videoId = url.pathname === '/watch'
      ? url.searchParams.get('v')
      : videoPathPattern.exec(url.pathname)?.[1];
  }

  if (!videoId || !videoIdPattern.test(videoId)) return null;
  return { src: `https://www.youtube.com/embed/${videoId}`, height: 225 };
}
