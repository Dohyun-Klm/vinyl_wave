import { useEffect, useState } from 'react'
import { apiRequest } from './api'

export function useApiResource(path, refreshKey = 0) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    apiRequest(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ path, version, refreshKey, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, version, refreshKey, error })
    })
    return () => controller.abort()
  }, [path, version, refreshKey])

  const samePath = result?.path === path
  const current = samePath && result.version === version && result.refreshKey === refreshKey
  return {
    data: samePath ? result.data : undefined,
    error: current ? result.error : undefined,
    loading: Boolean(path && !current),
    reload: () => setVersion(previous => previous + 1),
  }
}
