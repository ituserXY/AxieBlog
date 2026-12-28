<script setup lang="ts">
const props = defineProps<{ request: <T>(path: string, method?: string, data?: unknown) => Promise<T> }>()
const status = ref<{ bound: boolean; configured: boolean }>()
const password = ref(''),
  code = ref(''),
  error = ref(''),
  busy = ref(false)
onMounted(async () => {
  try {
    status.value = await props.request('auth/binding')
  } catch {
    error.value = '读取绑定状态失败'
  }
})
async function submit() {
  if (!status.value || busy.value) return
  const unlink = status.value.bound
  if (unlink && !confirm('解绑后小程序会话将立即失效，确认继续？')) return
  busy.value = true
  error.value = ''
  code.value = ''
  try {
    const result = await props.request<{ code?: string }>('auth/bind-codes', 'POST', {
      password: password.value,
      unlink,
    })
    code.value = result.code || ''
    if (unlink) {
      status.value.bound = false
      error.value = '已解除绑定'
    }
  } catch (e: any) {
    error.value =
      e.status === 403
        ? '请检查站主密码'
        : e.status === 429
          ? '尝试过多，请稍后重试'
          : '操作失败，请重新打开绑定面板'
  } finally {
    password.value = ''
    busy.value = false
  }
}
</script>
<template>
  <h3>微信小程序</h3>
  <template v-if="status">
    <p v-if="!status.configured">服务器尚未配置微信 AppID 和 AppSecret。</p>
    <form v-if="status.bound || status.configured" @submit.prevent="submit">
      <p>
        {{ status.bound ? '当前已绑定站主微信。' : '输入站主密码获取一次性绑定码，在小程序「我的」中使用。' }}
      </p>
      <input
        v-model="password"
        required
        type="password"
        autocomplete="current-password"
        placeholder="站主密码"
      />
      <button class="primary" :disabled="busy">{{ status.bound ? '解除绑定' : '生成绑定码' }}</button>
      <p v-if="code">仅限本人使用，5 分钟内有效。重新生成会替换旧码。</p>
      <output>{{ code }}</output>
    </form>
  </template>
  <p v-if="error">{{ error }}</p>
</template>
<style scoped>
input {
  padding: 10px 12px;
  width: 100%;
  border: 1px solid #cad6cd;
  border-radius: 8px;
}
output {
  font: bold 24px monospace;
  letter-spacing: 3px;
}
</style>
