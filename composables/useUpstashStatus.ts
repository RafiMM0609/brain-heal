import { ref } from 'vue'

// Shared singleton state populated directly from /api/bootstrap (0 extra /api/health pings on boot)
const isConnected = ref(true)
const latency = ref<number | null>(null)
const endpointHost = ref<string>('Upstash Cloud')
const isChecking = ref(false)

export function useUpstashStatus() {
  function setConnectedStatus(connected: boolean) {
    isConnected.value = connected
  }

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

  return {
    isConnected,
    latency,
    endpointHost,
    isChecking,
    setConnectedStatus,
    checkHealth
  }
}
