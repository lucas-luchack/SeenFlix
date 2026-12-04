<script setup lang="ts">
import { computed, ref } from 'vue'

import { MAX_RATING } from '../services/user-media'

// Note saisie en étoiles entières (1 à 5). Au survol, les étoiles jusqu'à la souris se colorent
// pour prévisualiser la note ; sans survol, on affiche la note enregistrée.
const props = withDefaults(
  defineProps<{
    modelValue: number | null
    max?: number
    disabled?: boolean
  }>(),
  { max: MAX_RATING, disabled: false },
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const hovered = ref<number | null>(null)

const stars = computed(() => Array.from({ length: props.max }, (_, index) => index + 1))
const filledUpTo = computed(() => hovered.value ?? props.modelValue ?? 0)

function select(value: number) {
  if (!props.disabled) emit('update:modelValue', value)
}
</script>

<template>
  <div class="star-rating" role="group" aria-label="Ma note" @mouseleave="hovered = null">
    <button
      v-for="value in stars"
      :key="value"
      type="button"
      class="star-rating__star"
      :class="{ 'star-rating__star--filled': value <= filledUpTo }"
      :aria-label="`${value} étoile${value > 1 ? 's' : ''} sur ${max}`"
      :aria-pressed="value === modelValue"
      :disabled="disabled"
      @mouseenter="hovered = value"
      @focus="hovered = value"
      @blur="hovered = null"
      @click="select(value)"
    >
      ★
    </button>
  </div>
</template>

<style scoped>
.star-rating {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
}

.star-rating__star {
  padding: 0 0.1rem;
  border: none;
  background: none;
  color: #94a3b8;
  font-size: 1.7rem;
  line-height: 1;
  cursor: pointer;
  transition:
    color 0.15s ease,
    transform 0.15s ease;
}

.star-rating__star--filled {
  color: #f5b301;
}

.star-rating__star:hover {
  transform: scale(1.15);
}

.star-rating__star:focus-visible {
  outline: 2px solid #4338ca;
  outline-offset: 2px;
  border-radius: 4px;
}

.star-rating__star:disabled {
  cursor: progress;
  opacity: 0.6;
}

@media (prefers-reduced-motion: reduce) {
  .star-rating__star {
    transition: none;
  }
}
</style>
