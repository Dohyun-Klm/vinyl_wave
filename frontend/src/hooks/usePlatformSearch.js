import { useEffect, useState } from 'react';
import { searchYouTube } from '../services/platformServices';

const emptyState = { results: [], isLoading: false, error: null };
const loadingState = { ...emptyState, isLoading: true };

export function usePlatformSearch(query) {
  const [completed, setCompleted] = useState(null);

  useEffect(() => {
    if (!query) return;

    let ignore = false;
    const timer = setTimeout(async () => {
      try {
        const results = await searchYouTube(query);
        if (!ignore) setCompleted({ ...emptyState, query, results });
      } catch {
        if (!ignore) {
          setCompleted({ ...emptyState, query, error: 'YouTube 검색 결과를 불러오지 못했습니다.' });
        }
      }
    }, 300);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [query]);

  if (!query) return emptyState;
  return completed?.query === query ? completed : loadingState;
}
