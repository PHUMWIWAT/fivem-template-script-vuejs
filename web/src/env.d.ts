/// <reference types="vite/client" />
/// <reference types="unplugin-icons/types/vue" />

declare function GetParentResourceName(): string

interface Window {
  GetParentResourceName?: () => string
  invokeNative?: (...args: unknown[]) => unknown
}
