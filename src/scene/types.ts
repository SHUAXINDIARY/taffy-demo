import type { StyleInput } from '@taffyjs/wasm'

export type LayoutMode = 'flex' | 'grid' | 'free'

export type SceneRenderer = 'canvas' | 'group'

export type CardTone = 'mint' | 'coral' | 'sky' | 'amber' | 'slate'

export type CanvasCardPayload = {
  kind: 'hero' | 'metric' | 'input' | 'trace' | 'module'
  title: string
  eyebrow: string
  value?: string
  description?: string
  tone: CardTone
  tags?: readonly string[]
}

export type CanvasPayload = {
  kind: 'beacon'
  tone: CardTone
}

export type SceneNode = {
  id: string
  renderer: SceneRenderer
  style: StyleInput
  children: readonly string[]
  payload?: CanvasCardPayload | CanvasPayload
}

export type SceneEdge = {
  id: string
  from: string
  to: string
  tone: CardTone
}

export type LayoutControls = {
  mode: LayoutMode
  gap: number
  padding: number
  flexDirection: 'row' | 'column'
  gridColumns: number
}

export type SceneDocument = {
  rootId: string
  nodes: Readonly<Record<string, SceneNode>>
  edges: readonly SceneEdge[]
  controls: LayoutControls
}

export type LayoutBox = {
  x: number
  y: number
  width: number
  height: number
}

export type SelectionState = {
  selectedId: string | null
  hoveredId: string | null
}
