import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

import type { MediaDetail } from '../services/catalog'
import { useAuthStore } from '../stores/auth'
import { useToastStore } from '../stores/toast'
import MovieDetailView from '../views/MovieDetailView.vue'

function lastToast(toast: ReturnType<typeof useToastStore>) {
  return toast.toasts[toast.toasts.length - 1]
}

vi.mock('../services/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/catalog')>()
  return {
    ...actual,
    getMediaDetail: vi.fn<(type: 'movie' | 'tv', id: number) => Promise<MediaDetail>>(),
  }
})

vi.mock('../services/user-media', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/user-media')>()
  return {
    ...actual,
    fetchRating: vi.fn<() => Promise<number | null>>(),
    saveRating: vi.fn<() => Promise<void>>(),
    removeRating: vi.fn<() => Promise<void>>(),
    fetchWatched: vi.fn<() => Promise<boolean>>(),
    markWatched: vi.fn<() => Promise<void>>(),
    unmarkWatched: vi.fn<() => Promise<void>>(),
  }
})

const catalog = await import('../services/catalog')
const userMedia = await import('../services/user-media')

const movie: MediaDetail = {
  tmdbId: 550,
  type: 'movie',
  title: 'Fight Club',
  overview: '',
  posterPath: null,
  releaseDate: null,
  rating: 8.4,
  voteCount: 1000,
  genreIds: [],
  runtime: null,
  genres: [],
}

const RouterLinkStub = defineComponent({
  setup(_, { slots }) {
    return () => h('a', slots.default?.())
  },
})

async function mountDetail() {
  vi.mocked(catalog.getMediaDetail).mockResolvedValue(movie)
  const wrapper = mount(MovieDetailView, {
    props: { type: 'movie', id: 550 },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return wrapper
}

function filledStars(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.star-rating__star--filled').length
}

describe('MovieDetailView : note, vu et commentaire', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.mocked(catalog.getMediaDetail).mockReset()
    vi.mocked(userMedia.fetchRating).mockReset().mockResolvedValue(null)
    vi.mocked(userMedia.fetchWatched).mockReset().mockResolvedValue(false)
    vi.mocked(userMedia.saveRating).mockReset().mockResolvedValue()
    vi.mocked(userMedia.removeRating).mockReset().mockResolvedValue()
    vi.mocked(userMedia.markWatched).mockReset().mockResolvedValue()
    vi.mocked(userMedia.unmarkWatched).mockReset().mockResolvedValue()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('hides the rating, watched and comment controls for anonymous users', async () => {
    const wrapper = await mountDetail()

    expect(wrapper.find('.star-rating').exists()).toBe(false)
    expect(wrapper.find('.watched-toggle').exists()).toBe(false)
    expect(wrapper.find('.personal-comment').exists()).toBe(false)
    expect(userMedia.fetchRating).not.toHaveBeenCalled()
  })

  it('loads the saved rating and watched status of the user', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    vi.mocked(userMedia.fetchRating).mockResolvedValue(3)
    vi.mocked(userMedia.fetchWatched).mockResolvedValue(true)

    const wrapper = await mountDetail()

    expect(userMedia.fetchRating).toHaveBeenCalledWith('movie', 550)
    expect(filledStars(wrapper)).toBe(3)
    expect(wrapper.find('.watched-toggle').text()).toContain('Vu')
    expect(wrapper.find('.watched-toggle').attributes('aria-pressed')).toBe('true')
  })

  it('previews the rating on hover and goes back to the saved rating on leave', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    vi.mocked(userMedia.fetchRating).mockResolvedValue(2)

    const wrapper = await mountDetail()
    const stars = wrapper.findAll('.star-rating__star')
    expect(stars).toHaveLength(5)

    await stars[3]!.trigger('mouseenter')
    expect(filledStars(wrapper)).toBe(4)

    await wrapper.find('.star-rating').trigger('mouseleave')
    expect(filledStars(wrapper)).toBe(2)
  })

  it('saves the chosen rating and marks the title as watched', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })

    const wrapper = await mountDetail()
    await wrapper.findAll('.star-rating__star')[4]!.trigger('click')
    await flushPromises()

    expect(userMedia.saveRating).toHaveBeenCalledWith('movie', 550, 5)
    expect(filledStars(wrapper)).toBe(5)
    expect(wrapper.find('.watched-toggle').attributes('aria-pressed')).toBe('true')
  })

  it('calls the watched route when toggling the status', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })

    const wrapper = await mountDetail()
    await wrapper.find('.watched-toggle').trigger('click')
    await flushPromises()

    expect(userMedia.markWatched).toHaveBeenCalledWith('movie', 550)
    expect(wrapper.find('.watched-toggle').text()).toContain('Vu')
  })

  it('keeps the comment private to its author and restores it on the next visit', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })

    const wrapper = await mountDetail()
    const textarea = wrapper.find('.personal-comment__input')
    await textarea.setValue('  Un classique  ')
    await wrapper.find('.comment-save').trigger('click')

    expect(localStorage.getItem('seenflix.comment:alice@example.org:movie:550')).toBe(
      'Un classique',
    )

    const other = await mountDetail()
    expect((other.find('.personal-comment__input').element as HTMLTextAreaElement).value).toBe(
      'Un classique',
    )

    useAuthStore().setSession({ accessToken: 'token', user: { email: 'bob@example.org' } })
    const bob = await mountDetail()
    expect((bob.find('.personal-comment__input').element as HTMLTextAreaElement).value).toBe('')
  })

  it('shows a success toast when the rating is added and removed', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    const toast = useToastStore()

    const wrapper = await mountDetail()
    await wrapper.findAll('.star-rating__star')[3]!.trigger('click')
    await flushPromises()
    expect(lastToast(toast)).toMatchObject({
      type: 'success',
      message: 'Note enregistrée : 4 / 5.',
    })

    await wrapper.find('.link-button').trigger('click')
    await flushPromises()
    expect(lastToast(toast)).toMatchObject({ type: 'success', message: 'Note retirée.' })
  })

  it('shows a success toast when the title is marked or unmarked as watched', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    const toast = useToastStore()

    const wrapper = await mountDetail()
    await wrapper.find('.watched-toggle').trigger('click')
    await flushPromises()
    expect(lastToast(toast)).toMatchObject({ type: 'success', message: 'Marqué comme vu.' })

    await wrapper.find('.watched-toggle').trigger('click')
    await flushPromises()
    expect(lastToast(toast)).toMatchObject({ type: 'success', message: 'Retiré des vus.' })
  })
})
