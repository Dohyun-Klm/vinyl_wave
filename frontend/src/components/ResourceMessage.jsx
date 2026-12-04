import { apiErrorMessage } from '../services/api'

export default function ResourceMessage({ resource, loading = '불러오는 중…' }) {
  if (resource.error) {
    return (
      <div className="collection-actions">
        <p role="alert">{apiErrorMessage(resource.error, '불러오지 못했어요. 다시 시도해 주세요.')}</p>
        <button type="button" className="button-secondary" onClick={resource.reload}>다시 불러오기</button>
      </div>
    )
  }
  return !resource.data && resource.loading ? <p role="status">{loading}</p> : null
}
