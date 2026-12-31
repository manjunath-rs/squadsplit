import type { NitroFetchOptions, NitroFetchRequest } from 'nitropack'

export function resolveApiUrl(path: string, explicitBase?: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path
  }

  const config = useRuntimeConfig()
  const base = String(explicitBase || config.public.apiBase || 'http://localhost:4000/api').replace(
    /\/+$/,
    '',
  )

  let normalizedPath = path.startsWith('/') ? path : `/${path}`
  if (base.endsWith('/api') && (normalizedPath === '/api' || normalizedPath.startsWith('/api/'))) {
    normalizedPath = normalizedPath.slice(4) || '/'
  }

  return `${base}${normalizedPath}`
}

export function useApiUrl(path: string): string {
  return resolveApiUrl(path)
}

export function apiFetch<T = unknown>(
  path: string,
  options: NitroFetchOptions<NitroFetchRequest> = {},
): Promise<T> {
  const url = resolveApiUrl(path)
  const mergedHeaders: Record<string, string> = {}

  if (import.meta.server) {
    const reqHeaders = useRequestHeaders(['cookie'])
    if (reqHeaders.cookie) {
      mergedHeaders.cookie = reqHeaders.cookie
    }
  }

  if (options.headers) {
    const incoming = new Headers(options.headers as HeadersInit)
    incoming.forEach((value, key) => {
      mergedHeaders[key] = value
    })
  }

  return $fetch<T>(url, {
    ...options,
    credentials: 'include',
    headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
  })
}
