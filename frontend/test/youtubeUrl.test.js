import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getYouTubeEmbedUrl } from '../src/services/youtubeUrl.js';

test('supported YouTube video links produce the official embed URL', () => {
  for (const input of [
    ' https://www.youtube.com/watch?v=M7lc1UVf-VE ',
    'https://youtu.be/M7lc1UVf-VE?si=tracking',
    'https://music.youtube.com/watch?v=M7lc1UVf-VE',
    'https://www.youtube.com/shorts/M7lc1UVf-VE',
  ]) {
    assert.deepEqual(getYouTubeEmbedUrl(input), {
      src: 'https://www.youtube.com/embed/M7lc1UVf-VE',
      height: 225,
    });
  }
});

test('malformed, non-video and foreign links are rejected', () => {
  for (const input of [
    '재즈',
    'https://www.youtube.com/playlist?list=123',
    'https://youtube.com.example/watch?v=M7lc1UVf-VE',
    'http://youtu.be/M7lc1UVf-VE',
    'https://user@www.youtube.com/watch?v=M7lc1UVf-VE',
    'https://www.youtube.com:444/watch?v=M7lc1UVf-VE',
    'https://youtu.be/M7lc1UVf-VE/extra',
    'https://www.youtube.com/watch?v=too-short',
  ]) {
    assert.equal(getYouTubeEmbedUrl(input), null, input);
  }
});
