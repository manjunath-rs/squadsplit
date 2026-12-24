export function extractInviteCode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const match = trimmed.match(/\/join\/([^/?#]+)/i)
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim()
    } catch {
      return match[1].trim()
    }
  }

  return trimmed.replace(/^\/+|\/+$/g, '')
}

export function useJoinModal() {
  const isOpen = useState<boolean>('squadsplit:join-modal-open', () => false)

  function open() {
    isOpen.value = true
  }

  function close() {
    isOpen.value = false
  }

  return {
    isOpen,
    open,
    close,
  }
}
