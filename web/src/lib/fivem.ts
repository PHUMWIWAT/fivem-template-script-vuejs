import { onMounted, onUnmounted } from 'vue'
import type { NuiMessage } from '../types/fivem'

export function isEnvBrowser(): boolean {
  return typeof window.invokeNative !== 'function'
}

export function getResourceName(): string {
  if (typeof window.GetParentResourceName === 'function') {
    return window.GetParentResourceName()
  }

  return 'nui-frame-app'
}

export async function fetchNui<T = unknown>(
  eventName: string,
  data?: unknown,
): Promise<T | undefined> {
  if (isEnvBrowser()) {
    console.debug(`[NUI mock] ${eventName}`, data)
    return undefined
  }

  const response = await fetch(`https://${getResourceName()}/${eventName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data ?? {}),
  })

  const text = await response.text()
  if (!text) return undefined

  return JSON.parse(text) as T
}

export function useNuiEvent<T = unknown>(
  action: string,
  handler: (data: T) => void,
): void {
  const listener = (event: MessageEvent<NuiMessage<T> | undefined>) => {
    const payload = event.data
    if (!payload || payload.action !== action) return
    handler(payload.data)
  }

  onMounted(() => window.addEventListener('message', listener))
  onUnmounted(() => window.removeEventListener('message', listener))
}
