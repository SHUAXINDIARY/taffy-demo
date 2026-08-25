import {
  AlignContent,
  Display,
  FlexDirection,
  FlexWrap,
  GridPlacement,
  GridTemplateComponent,
  Position,
  RepetitionCount,
  TrackSizingFunction,
  type StyleInput,
} from '@taffyjs/wasm'
import type {
  CanvasCardPayload,
  LayoutControls,
  LayoutMode,
  SceneDocument,
  SceneNode,
} from './types'

const DEFAULT_CONTROLS: LayoutControls = {
  mode: 'flex',
  gap: 18,
  padding: 32,
  flexDirection: 'row',
  gridColumns: 12,
}

const cardPayloads: Readonly<Record<string, CanvasCardPayload>> = {
  hero: {
    kind: 'hero',
    eyebrow: 'TAFFY LAYOUT ENGINE',
    title: 'A shared geometry pass for every Canvas element.',
    description:
      'Taffy owns every box before a single Canvas renderer paints cards, labels, controls, and edges.',
    tone: 'mint',
    tags: ['WASM', '60 FPS budget', 'DPR aware'],
  },
  source: {
    kind: 'metric',
    eyebrow: 'SOURCE',
    title: 'Scene nodes',
    value: '06',
    description: 'Stable IDs mapped to Taffy NodeIds',
    tone: 'coral',
  },
  engine: {
    kind: 'module',
    eyebrow: 'COMPUTE',
    title: 'Layout pass',
    value: '1.4 ms',
    description: 'Flex, Grid, and absolute Free positioning',
    tone: 'sky',
  },
  overlay: {
    kind: 'module',
    eyebrow: 'CANVAS HUD',
    title: 'Canvas controls',
    value: 'Ready',
    description: 'Pointer hit regions drive the same scene state as the renderer.',
    tone: 'amber',
  },
  canvas: {
    kind: 'module',
    eyebrow: 'CANVAS 2D',
    title: 'Viewport paint',
    value: 'DPR 2',
    description: 'Guides, edges, bounds, and canvas-only marks.',
    tone: 'mint',
  },
  trace: {
    kind: 'trace',
    eyebrow: 'FRAME TRACE',
    title: 'Compute -> map -> paint',
    description: 'Each change is coalesced into one requestAnimationFrame.',
    tone: 'slate',
  },
  label: {
    kind: 'input',
    eyebrow: 'CANVAS FIELD',
    title: 'Node label',
    description: 'A canvas-drawn field that moves with the computed layout.',
    tone: 'coral',
  },
}

const flexSizes: Readonly<Record<string, StyleInput>> = {
  hero: { position: Position.Relative, size: { width: 520, height: 252 }, flexGrow: 3 },
  source: { position: Position.Relative, size: { width: 246, height: 252 }, flexGrow: 1 },
  engine: { position: Position.Relative, size: { width: 246, height: 184 }, flexGrow: 1 },
  overlay: { position: Position.Relative, size: { width: 246, height: 184 }, flexGrow: 1 },
  canvas: { position: Position.Relative, size: { width: 246, height: 184 }, flexGrow: 1 },
  trace: { position: Position.Relative, size: { width: 520, height: 172 }, flexGrow: 2 },
  label: { position: Position.Relative, size: { width: 246, height: 172 }, flexGrow: 1 },
}

const gridStyle = (column: number, span: number, row: number): StyleInput => ({
  position: Position.Relative,
  gridColumn: {
    start: GridPlacement.Line(column),
    end: GridPlacement.Span(span),
  },
  gridRow: {
    start: GridPlacement.Line(row),
    end: GridPlacement.Span(1),
  },
})

const gridSizes: Readonly<Record<string, StyleInput>> = {
  hero: gridStyle(1, 7, 1),
  source: gridStyle(8, 5, 1),
  engine: gridStyle(1, 4, 2),
  overlay: gridStyle(5, 4, 2),
  canvas: gridStyle(9, 4, 2),
  trace: gridStyle(1, 8, 3),
  label: gridStyle(9, 4, 3),
}

const gridSpans: Readonly<Record<string, number>> = {
  hero: 7,
  source: 5,
  engine: 4,
  overlay: 4,
  canvas: 4,
  trace: 8,
  label: 4,
}

const freeSizes: Readonly<Record<string, StyleInput>> = {
  hero: {
    position: Position.Absolute,
    inset: { left: 32, top: 32 },
    size: { width: 520, height: 252 },
  },
  source: {
    position: Position.Absolute,
    inset: { left: 570, top: 32 },
    size: { width: 246, height: 252 },
  },
  engine: {
    position: Position.Absolute,
    inset: { left: 32, top: 302 },
    size: { width: 246, height: 184 },
  },
  overlay: {
    position: Position.Absolute,
    inset: { left: 296, top: 302 },
    size: { width: 246, height: 184 },
  },
  canvas: {
    position: Position.Absolute,
    inset: { left: 560, top: 302 },
    size: { width: 246, height: 184 },
  },
  trace: {
    position: Position.Absolute,
    inset: { left: 32, top: 504 },
    size: { width: 520, height: 172 },
  },
  label: {
    position: Position.Absolute,
    inset: { left: 570, top: 504 },
    size: { width: 246, height: 172 },
  },
}

const getRootStyle = (controls: LayoutControls): StyleInput => {
  const shared: StyleInput = {
    gap: { width: controls.gap, height: controls.gap },
    padding: controls.padding,
  }

  if (controls.mode === 'grid') {
    return {
      ...shared,
      display: Display.Grid,
      gridTemplateColumns: [
        GridTemplateComponent.Repeat(
          RepetitionCount.Count(controls.gridColumns),
          [TrackSizingFunction.Fr(1)],
        ),
      ],
      gridTemplateRows: [
        GridTemplateComponent.Single(TrackSizingFunction.Fr(1.45)),
        GridTemplateComponent.Single(TrackSizingFunction.Fr(1)),
        GridTemplateComponent.Single(TrackSizingFunction.Fr(0.92)),
      ],
    }
  }

  if (controls.mode === 'free') {
    return { ...shared, display: Display.Block }
  }

  return {
    ...shared,
    display: Display.Flex,
    flexDirection:
      controls.flexDirection === 'row' ? FlexDirection.Row : FlexDirection.Column,
    flexWrap: controls.flexDirection === 'row' ? FlexWrap.Wrap : FlexWrap.NoWrap,
    alignContent: AlignContent.Start,
  }
}

const getNodeStyle = (id: string, mode: LayoutMode): StyleInput => {
  if (mode === 'grid') return gridSizes[id]
  if (mode === 'free') return freeSizes[id]
  return flexSizes[id]
}

const createNode = (id: string, mode: LayoutMode): SceneNode => ({
  id,
  renderer: 'canvas',
  style: getNodeStyle(id, mode),
  children: [],
  payload: cardPayloads[id],
})

const createBeacon = (): SceneNode => ({
  id: 'beacon',
  renderer: 'canvas',
  style: {
    position: Position.Absolute,
    inset: { right: 356, bottom: 44 },
    size: { width: 30, height: 30 },
  },
  children: [],
  payload: { kind: 'beacon', tone: 'sky' },
})

export const createSampleScene = (
  mode: LayoutMode = 'flex',
  controlOverrides: Partial<LayoutControls> = {},
): SceneDocument => {
  const controls = { ...DEFAULT_CONTROLS, ...controlOverrides, mode }
  const childIds = [...Object.keys(cardPayloads), 'beacon']
  const nodes: Record<string, SceneNode> = {
    root: {
      id: 'root',
      renderer: 'group',
      style: getRootStyle(controls),
      children: childIds,
    },
  }

  childIds.forEach((id) => {
    nodes[id] = id === 'beacon' ? createBeacon() : createNode(id, mode)
  })

  return {
    rootId: 'root',
    controls,
    nodes,
    edges: [
      { id: 'source-engine', from: 'source', to: 'engine', tone: 'coral' },
      { id: 'engine-overlay', from: 'engine', to: 'overlay', tone: 'sky' },
      { id: 'engine-canvas', from: 'engine', to: 'canvas', tone: 'mint' },
      { id: 'overlay-trace', from: 'overlay', to: 'trace', tone: 'amber' },
    ],
  }
}

export const changeMode = (scene: SceneDocument, mode: LayoutMode): SceneDocument =>
  createSampleScene(mode, scene.controls)

export const updateControls = (
  scene: SceneDocument,
  updates: Partial<Omit<LayoutControls, 'mode'>>,
): SceneDocument => {
  const controls = { ...scene.controls, ...updates }
  const root = scene.nodes[scene.rootId]

  return {
    ...scene,
    controls,
    nodes: {
      ...scene.nodes,
      [scene.rootId]: { ...root, style: getRootStyle(controls) },
    },
  }
}

export const moveFreeNode = (
  scene: SceneDocument,
  id: string,
  left: number,
  top: number,
): SceneDocument => {
  const node = scene.nodes[id]
  if (!node || scene.controls.mode !== 'free') return scene

  return {
    ...scene,
    nodes: {
      ...scene.nodes,
      [id]: {
        ...node,
        style: {
          ...node.style,
          position: Position.Absolute,
          inset: { left: Math.max(0, left), top: Math.max(0, top) },
        },
      },
    },
  }
}

export const updateGridPlacement = (
  scene: SceneDocument,
  id: string,
  column: number,
  row: number,
): SceneDocument => {
  const node = scene.nodes[id]
  if (!node || node.renderer === 'group' || scene.controls.mode !== 'grid') return scene

  const span = gridSpans[id] ?? 1
  return {
    ...scene,
    nodes: {
      ...scene.nodes,
      [id]: {
        ...node,
        style: {
          ...node.style,
          position: Position.Relative,
          gridColumn: {
            start: GridPlacement.Line(Math.max(1, column)),
            end: GridPlacement.Span(span),
          },
          gridRow: {
            start: GridPlacement.Line(Math.max(1, row)),
            end: GridPlacement.Span(1),
          },
        },
      },
    },
  }
}
