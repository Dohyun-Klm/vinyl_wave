import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getYouTubeEmbedUrl } from '../src/services/youtubeUrl.js';

test('supported YouTube video links produce the official embed URL', () => {
  for (const input of [
    ' https://www.youtube.com/watch?v=M7lc1UVf-VE ',
    'https://youtu.be/M7lc1UVf-VE?si=tracking',
    'https://music.youtube.com/watch?v=M7lc1UVf-VE',
    'https://www.youtube.com/shorts/M7lc1UVf-VE',
    'https://www.youtube.com/watch?v=M7lc1UVf-VE&list=PLC77007E23FF423C6',
  ]) {
    const { src, height } = getYouTubeEmbedUrl(input, 'http://127.0.0.1:4186');
    assert.equal(height, 270);
    assert.equal(src, 'https://www.youtube.com/embed/M7lc1UVf-VE?enablejsapi=1&playsinline=1&origin=http%3A%2F%2F127.0.0.1%3A4186');
  }
});

test('YouTube playlist share links produce the official playlist embed URL', () => {
  for (const input of [
    'https://www.youtube.com/playlist?list=PLC77007E23FF423C6&si=tracking',
    'https://music.youtube.com/playlist?list=PLC77007E23FF423C6',
    'https://www.youtube.com/embed/videoseries?list=PLC77007E23FF423C6',
  ]) {
    const { src, height } = getYouTubeEmbedUrl(input, 'http://127.0.0.1:4186');
    assert.equal(height, 270);
    assert.equal(src, 'https://www.youtube.com/embed?listType=playlist&list=PLC77007E23FF423C6&enablejsapi=1&playsinline=1&origin=http%3A%2F%2F127.0.0.1%3A4186');
  }
});

test('malformed and foreign links are rejected', () => {
  for (const input of [
    '재즈',
    'https://www.youtube.com/playlist?list=123',
    'https://www.youtube.com/playlist?list=PLC77007E23FF423C6%26autoplay%3D1',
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
