import { ref, onMounted } from 'vue'

// Shared singleton state so `/api/health` is only checked once per session after idle
const isConnected = ref(true)
const latency = ref<number | null>(null)
const endpointHost = ref<string>('Upstash Cloud')
const isChecking = ref(false)
let hasScheduledInitialCheck = false

export function useUpstashStatus() {
  async function checkHealth() {
    if (!import.meta.client || isChecking.value) return
    try {
      isChecking.value = true
      const data = await $fetch<{
        redisConnected: boolean
        latencyMs?: number
        endpointHost?: string
      }>('/api/health')
      isConnected.value = !!data.redisConnected
      if (data.latencyMs !== undefined) latency.value = data.latencyMs
      if (data.endpointHost) endpointHost.value = data.endpointHost
    } catch {
      isConnected.value = false
    } finally {
      isChecking.value = false
    }
  }

  if (import.meta.client) {
    onMounted(() => {
      if (hasScheduledInitialCheck) return
      hasScheduledInitialCheck = true
      const run = () => { checkHealth().catch(() => {}) }
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(run, { timeout: 2000 })
      } else {
        setTimeout(run, 1500)
      }
    })
  }

  return {
    isConnected,
    latency,
    endpointHost,
    isChecking,
    checkHealth
  }
}
