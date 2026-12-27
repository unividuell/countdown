import { defineAsyncComponent, h } from 'vue'
import type { AsyncComponentLoader, Component } from 'vue'

const NOTE = 'text-sm text-on-surface-variant'

const Loading = () => h('p', { class: NOTE }, 'Lädt …')

/**
 * A part with a heavy dependency loads on demand. A tab open across a deploy asks for a chunk that
 * is gone: without the sentence in [failed] its place stays empty.
 */
export function asyncPart(loader: AsyncComponentLoader, failed: string): Component {
  return defineAsyncComponent({
    loader,
    loadingComponent: Loading,
    errorComponent: () => h('p', { class: NOTE }, failed),
    delay: 200,
  })
}
