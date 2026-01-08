export type ApiErrorBody = {
  error: {
    code: string
    message: string
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (res.ok) {
    return (await res.json()) as T
  }

  let message = `请求失败（HTTP ${res.status}）`
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>
    if (body?.error?.message) message = body.error.message
  } catch {
    // ignore JSON parse errors
  }

  throw new Error(message)
}

