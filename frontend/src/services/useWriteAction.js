import { useRef, useState } from 'react'
import { apiErrorMessage } from './api'

export function useWriteAction() {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState(null)

  async function run(operation, success) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setMessage(null)
    try {
      await operation()
      if (success) setMessage({ text: success })
    } catch (error) {
      setMessage({ error: true, text: apiErrorMessage(error) })
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return { pending, message, run }
}
