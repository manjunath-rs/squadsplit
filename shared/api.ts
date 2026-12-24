export type Outing = {
  title: string;
  organizerName: string;
  memberCount: number;
};

export type RequestOptions = {
  /** Bearer session token for native/mobile clients. Web uses HttpOnly cookies via credentials: 'include'. */
  token?: string;
};

function buildHeaders(options?: RequestOptions): HeadersInit | undefined {
  if (!options?.token) return undefined;
  return { Authorization: `Bearer ${options.token}` };
}

export async function previewInvite(
  base: string,
  code: string,
  options?: RequestOptions
): Promise<Outing> {
  const value = code.trim();
  if (!value || value === '.' || value === '..') throw new Error('Enter an invite code.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(
      base.replace(/\/+$/, '') + '/join/' + encodeURIComponent(value),
      {
        signal: controller.signal,
        credentials: 'include',
        headers: buildHeaders(options),
      }
    );
    if (response.status === 404) throw new Error('This invite is invalid or disabled.');
    if (!response.ok) throw new Error('Could not load the outing. Try again.');
    const { outing } = await response.json();
    if (typeof outing?.title !== 'string') throw new Error('Unexpected invite response.');
    return outing;
  } finally {
    clearTimeout(timer);
  }
}
