export interface ToastMessage {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'success' | 'warning' | 'destructive'
}

export interface AddToastInput {
  title: string
  description?: string
  variant?: 'default' | 'success' | 'warning' | 'destructive'
  color?: 'primary' | 'success' | 'warning' | 'error' | 'neutral'
  duration?: number
}

export function useToast() {
  const toasts = useState<ToastMessage[]>('shadcn-toasts', () => [])

  function dismiss(id: string) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function add(input: AddToastInput) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const variant: ToastMessage['variant'] =
      input.variant ||
      (input.color === 'error'
        ? 'destructive'
        : input.color === 'warning'
          ? 'warning'
          : input.color === 'success' || input.color === 'primary'
            ? 'success'
            : 'default')

    toasts.value = [
      ...toasts.value,
      {
        id,
        title: input.title,
        description: input.description,
        variant,
      },
    ]

    if (import.meta.client) {
      setTimeout(() => {
        dismiss(id)
      }, input.duration ?? 4000)
    }

    return id
  }

  return {
    toasts,
    toast: add,
    add,
    dismiss,
  }
}
