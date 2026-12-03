import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

import App from '../App.vue'
import AuthView from '../views/AuthView.vue'
import { routes } from '../router'
import { useAuthStore } from '../stores/auth'
import { useToastStore } from '../stores/toast'

function lastToast(toast: ReturnType<typeof useToastStore>) {
  return toast.toasts[toast.toasts.length - 1]
}

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('auth toasts', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a success toast after a successful login', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        // Une Response ne se lit qu'une fois : chaque appel (ex. affiches de la page) reçoit la sienne
        .mockImplementation(() =>
          Promise.resolve(jsonResponse(200, { token: 'access', refresh_token: 'refresh' })),
        ),
    )
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.push('/login')
    await router.isReady()

    const wrapper = mount(AuthView, {
      props: { mode: 'login' },
      global: { plugins: [router, pinia] },
    })
    await wrapper.find('input[type="email"]').setValue('alice@example.org')
    await wrapper.find('input[type="password"]').setValue('Passw0rd!')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(lastToast(useToastStore())).toMatchObject({
      type: 'success',
      message: 'Connexion réussie. Bienvenue !',
    })
  })

  it('shows a success toast when logging out from the menu', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(200, [])))
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.push('/')
    await router.isReady()

    const wrapper = mount(App, { global: { plugins: [router, pinia] } })
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    await flushPromises()

    await wrapper.find('.nav-button').trigger('click')
    await flushPromises()

    const toast = useToastStore()
    expect(lastToast(toast)).toMatchObject({
      type: 'success',
      message: 'Vous êtes déconnecté.',
    })
  })
})
