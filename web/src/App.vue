<script setup lang="ts">
import { ref } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import IconDashboard from '~icons/lucide/layout-dashboard'
import IconX from '~icons/lucide/x'
import IconLogOut from '~icons/lucide/log-out'
import { fetchNui, isEnvBrowser, useNuiEvent } from './lib/fivem'

const visible = ref(isEnvBrowser())
const browser = isEnvBrowser()

useNuiEvent<boolean>('setVisible', (data) => {
  visible.value = data
})

async function close() {
  visible.value = false
  await fetchNui('close')
}

onKeyStroke('Escape', () => {
  if (visible.value) void close()
})
</script>

<template>
  <div v-if="visible" class="nui-root" @click.self="close">
    <section class="panel">
      <header class="panel-head">
        <span class="badge">
          <IconDashboard />
          NUI Template
        </span>
        <button class="icon-btn" type="button" aria-label="Close" @click="close">
          <IconX />
        </button>
      </header>

      <h1>Vue + Iconify</h1>
      <p>
        Copy this resource as a starter for other UI scripts. Open with
        <code>/openui</code>, close with Escape.
      </p>

      <p v-if="browser" class="hint">
        Browser preview — NUI callbacks are mocked until you run this in FiveM.
      </p>

      <footer>
        <button class="primary" type="button" @click="close">
          <IconLogOut />
          Close
        </button>
      </footer>
    </section>
  </div>
</template>
