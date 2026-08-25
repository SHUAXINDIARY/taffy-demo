import type {
  CanvasCardPayload,
  CardTone,
  LayoutBox,
  LayoutControls,
  LayoutMode,
  SceneDocument,
  SelectionState,
} from '../scene/types'
import type { Point, ViewportCamera } from '../viewport/coordinates'

type CanvasRenderState = {
  scene: SceneDocument
  boxes: ReadonlyMap<string, LayoutBox>
  selection: SelectionState
  camera: ViewportCamera
}

export type CanvasControlAction =
  | { type: 'mode'; mode: LayoutMode }
  | { type: 'gap'; value: number }
  | { type: 'padding'; value: number }
  | { type: 'direction'; value: 'row' | 'column' }
  | { type: 'gridColumns'; value: number }
  | { type: 'zoom'; delta: number }
  | { type: 'reset' }

type ControlHit = {
  box: LayoutBox
  resolve: (point: Point) => CanvasControlAction
}

const TONES: Readonly<Record<CardTone, { solid: string; ink: string; dim: string }>> = {
  mint: { solid: '#8fdbb1', ink: '#102419', dim: 'rgba(143, 219, 177, 0.52)' },
  coral: { solid: '#f48368', ink: '#33130e', dim: 'rgba(244, 131, 104, 0.52)' },
  sky: { solid: '#78b7ec', ink: '#0d2237', dim: 'rgba(120, 183, 236, 0.52)' },
  amber: { solid: '#f2bf67', ink: '#32230a', dim: 'rgba(242, 191, 103, 0.52)' },
  slate: { solid: '#97a1b1', ink: '#151b23', dim: 'rgba(151, 161, 177, 0.52)' },
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const pointInBox = (point: Point, box: LayoutBox): boolean =>
  point.x >= box.x &&
  point.x <= box.x + box.width &&
  point.y >= box.y &&
  point.y <= box.y + box.height

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly controlHits: ControlHit[] = []
  private controlPanel: LayoutBox | null = null
  private cssWidth = 0
  private cssHeight = 0
  private dpr = 1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D context is unavailable')
    this.context = context
  }

  resize(width: number, height: number): void {
    this.cssWidth = width
    this.cssHeight = height
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(width * this.dpr)
    this.canvas.height = Math.round(height * this.dpr)
    this.canvas.style.width = `${width}px`
    this.canvas.style.height = `${height}px`
  }

  render({ scene, boxes, selection, camera }: CanvasRenderState): void {
    const context = this.context
    context.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    context.clearRect(0, 0, this.cssWidth, this.cssHeight)
    context.fillStyle = '#11161c'
    context.fillRect(0, 0, this.cssWidth, this.cssHeight)

    context.save()
    context.beginPath()
    context.rect(0, 0, this.cssWidth, this.cssHeight)
    context.clip()
    context.setTransform(
      this.dpr * camera.zoom,
      0,
      0,
      this.dpr * camera.zoom,
      this.dpr * camera.x,
      this.dpr * camera.y,
    )
    this.drawGrid(camera)
    this.drawEdges(scene, boxes)
    this.drawScene(scene, boxes, selection)
    context.restore()

    context.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.drawInspector(scene.controls, selection, scene, camera)
    context.fillStyle = 'rgba(236, 244, 239, 0.42)'
    context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.fillText('TAFFY WASM / CANVAS-ONLY RENDERER', 20, this.cssHeight - 20)
  }

  getControlAction(point: Point): CanvasControlAction | null {
    for (let index = this.controlHits.length - 1; index >= 0; index -= 1) {
      const hit = this.controlHits[index]
      if (pointInBox(point, hit.box)) return hit.resolve(point)
    }
    return null
  }

  isControlPanel(point: Point): boolean {
    return this.controlPanel ? pointInBox(point, this.controlPanel) : false
  }

  dispose(): void {
    this.canvas.width = 0
    this.canvas.height = 0
    this.controlHits.length = 0
    this.controlPanel = null
  }

  private drawGrid(camera: ViewportCamera): void {
    const context = this.context
    const grid = 32
    const startX = Math.floor((-camera.x / camera.zoom) / grid) * grid
    const endX = Math.ceil((this.cssWidth - camera.x) / camera.zoom / grid) * grid
    const startY = Math.floor((-camera.y / camera.zoom) / grid) * grid
    const endY = Math.ceil((this.cssHeight - camera.y) / camera.zoom / grid) * grid

    context.lineWidth = 1 / camera.zoom
    context.strokeStyle = 'rgba(164, 185, 197, 0.07)'
    context.beginPath()
    for (let x = startX; x <= endX; x += grid) {
      context.moveTo(x, startY)
      context.lineTo(x, endY)
    }
    for (let y = startY; y <= endY; y += grid) {
      context.moveTo(startX, y)
      context.lineTo(endX, y)
    }
    context.stroke()
  }

  private drawEdges(scene: SceneDocument, boxes: ReadonlyMap<string, LayoutBox>): void {
    const context = this.context
    for (const edge of scene.edges) {
      const source = boxes.get(edge.from)
      const target = boxes.get(edge.to)
      if (!source || !target) continue

      const sourceX = source.x + source.width / 2
      const sourceY = source.y + source.height / 2
      const targetX = target.x + target.width / 2
      const targetY = target.y + target.height / 2
      const midpointX = (sourceX + targetX) / 2

      context.lineWidth = 1.5
      context.strokeStyle = TONES[edge.tone].dim
      context.setLineDash([5, 7])
      context.beginPath()
      context.moveTo(sourceX, sourceY)
      context.bezierCurveTo(midpointX, sourceY, midpointX, targetY, targetX, targetY)
      context.stroke()
      context.setLineDash([])
      context.fillStyle = TONES[edge.tone].solid
      context.beginPath()
      context.arc(midpointX, (sourceY + targetY) / 2, 3, 0, Math.PI * 2)
      context.fill()
    }
  }

  private drawScene(
    scene: SceneDocument,
    boxes: ReadonlyMap<string, LayoutBox>,
    selection: SelectionState,
  ): void {
    Object.values(scene.nodes).forEach((node) => {
      if (node.renderer === 'group') return
      const box = boxes.get(node.id)
      const payload = node.payload
      if (!box || !payload) return

      if (payload.kind === 'beacon') {
        this.drawBeacon(box, TONES[payload.tone], selection.selectedId === node.id)
        return
      }

      this.drawCard(box, payload, selection.selectedId === node.id, selection.hoveredId === node.id)
    })
  }

  private drawCard(
    box: LayoutBox,
    payload: CanvasCardPayload,
    selected: boolean,
    hovered: boolean,
  ): void {
    const context = this.context
    const tone = TONES[payload.tone]
    const border = selected ? '#f7f9f6' : hovered ? tone.solid : 'rgba(231, 240, 234, 0.19)'
    const inset = 18

    context.save()
    this.roundRect(box.x, box.y, box.width, box.height, 7)
    context.fillStyle = '#171f27'
    context.fill()
    context.lineWidth = selected ? 2 : 1
    context.strokeStyle = border
    context.stroke()
    context.fillStyle = tone.solid
    context.fillRect(box.x, box.y, 4, box.height)

    this.roundRect(box.x + 1, box.y + 1, Math.max(0, box.width - 2), Math.max(0, box.height - 2), 6)
    context.clip()

    context.fillStyle = '#aebac4'
    context.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.fillText(payload.eyebrow, box.x + inset, box.y + 30)
    context.fillStyle = tone.solid
    context.beginPath()
    context.arc(box.x + box.width - inset, box.y + 26, 4, 0, Math.PI * 2)
    context.fill()

    if (payload.kind === 'hero') {
      const titleBottom = this.drawWrappedText(
        payload.title,
        box.x + inset,
        box.y + 67,
        box.width - inset * 2,
        27,
        1.05,
        '#f7f9f6',
        600,
      )
      this.drawWrappedText(
        payload.description ?? '',
        box.x + inset,
        titleBottom + 17,
        box.width - inset * 2,
        12,
        1.45,
        '#aebac4',
        400,
      )
      context.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace'
      context.fillStyle = tone.solid
      let tagX = box.x + inset
      const tagY = box.y + box.height - 24
      payload.tags?.forEach((tag) => {
        const width = context.measureText(tag).width
        context.fillText(tag, tagX, tagY)
        context.fillRect(tagX, tagY + 4, width, 1)
        tagX += width + 15
      })
    } else if (payload.kind === 'metric' || payload.kind === 'module') {
      const value = payload.value ?? ''
      context.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace'
      const badgeWidth = context.measureText(value).width + 18
      const badgeY = box.y + Math.max(59, box.height - 108)
      this.roundRect(box.x + inset, badgeY, badgeWidth, 34, 3)
      context.fillStyle = tone.solid
      context.fill()
      context.fillStyle = tone.ink
      context.fillText(value, box.x + inset + 9, badgeY + 23)
      context.font = '600 16px system-ui, sans-serif'
      context.fillStyle = '#f7f9f6'
      context.fillText(payload.title, box.x + inset, badgeY + 61)
      this.drawWrappedText(
        payload.description ?? '',
        box.x + inset,
        badgeY + 82,
        box.width - inset * 2,
        12,
        1.42,
        '#aebac4',
        400,
      )
    } else if (payload.kind === 'trace') {
      context.font = '600 16px system-ui, sans-serif'
      context.fillStyle = '#f7f9f6'
      context.fillText(payload.title, box.x + inset, box.y + 64)
      this.drawWrappedText(
        payload.description ?? '',
        box.x + inset,
        box.y + 86,
        box.width - inset * 2,
        12,
        1.42,
        '#aebac4',
        400,
      )
      const bars = [0.32, 0.84, 0.57, 0.3, 0.88, 0.67, 0.32, 0.86, 0.57, 0.26, 0.89, 0.62]
      const gap = 5
      const barWidth = (box.width - inset * 2 - gap * (bars.length - 1)) / bars.length
      const baseline = box.y + box.height - 18
      context.fillStyle = tone.solid
      bars.forEach((height, index) => {
        const barHeight = Math.max(6, height * 34)
        context.fillRect(box.x + inset + index * (barWidth + gap), baseline - barHeight, barWidth, barHeight)
      })
    } else if (payload.kind === 'input') {
      context.font = '600 16px system-ui, sans-serif'
      context.fillStyle = '#f7f9f6'
      context.fillText(payload.title, box.x + inset, box.y + 64)
      this.drawWrappedText(
        payload.description ?? '',
        box.x + inset,
        box.y + 86,
        box.width - inset * 2,
        12,
        1.42,
        '#aebac4',
        400,
      )
      context.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace'
      context.fillStyle = '#f7f9f6'
      const inputY = box.y + box.height - 30
      context.fillText('Shared layout pass', box.x + inset, inputY)
      context.fillStyle = tone.solid
      context.fillRect(box.x + inset, inputY + 8, box.width - inset * 2, 1)
    }

    if (selected) {
      context.fillStyle = tone.solid
      context.fillRect(box.x - 4, box.y - 4, 7, 7)
      context.fillRect(box.x + box.width - 3, box.y + box.height - 3, 7, 7)
    }
    context.restore()
  }

  private drawBeacon(
    box: LayoutBox,
    tone: { solid: string; dim: string },
    selected: boolean,
  ): void {
    const context = this.context
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    context.save()
    context.fillStyle = tone.dim
    context.beginPath()
    context.arc(x, y, box.width / 2 + 9, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = tone.solid
    context.beginPath()
    context.arc(x, y, box.width / 2, 0, Math.PI * 2)
    context.fill()
    if (selected) {
      context.lineWidth = 2
      context.strokeStyle = '#f7f9f6'
      context.stroke()
    }
    context.restore()
  }

  private drawInspector(
    controls: LayoutControls,
    selection: SelectionState,
    scene: SceneDocument,
    camera: ViewportCamera,
  ): void {
    const context = this.context
    const panel: LayoutBox = {
      x: this.cssWidth - 304,
      y: 18,
      width: 286,
      height: this.cssHeight - 36,
    }
    this.controlPanel = panel
    this.controlHits.length = 0

    this.roundRect(panel.x, panel.y, panel.width, panel.height, 7)
    context.fillStyle = 'rgba(18, 24, 31, 0.97)'
    context.fill()
    context.lineWidth = 1
    context.strokeStyle = 'rgba(237, 244, 239, 0.18)'
    context.stroke()

    context.fillStyle = '#aebac4'
    context.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.fillText('TAFFY / WASM', panel.x + 16, panel.y + 23)
    context.fillStyle = '#f7f9f6'
    context.font = '600 17px system-ui, sans-serif'
    context.fillText('Canvas controls', panel.x + 16, panel.y + 51)

    const zoomOut = { x: panel.x + panel.width - 118, y: panel.y + 17, width: 28, height: 28 }
    const zoomIn = { x: panel.x + panel.width - 34, y: panel.y + 17, width: 28, height: 28 }
    this.drawButton(zoomOut, '-', false)
    this.drawButton(zoomIn, '+', false)
    context.fillStyle = '#aebac4'
    context.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.fillText(`${Math.round(camera.zoom * 100)}%`, panel.x + panel.width - 83, panel.y + 35)
    this.addControl(zoomOut, () => ({ type: 'zoom', delta: -0.1 }))
    this.addControl(zoomIn, () => ({ type: 'zoom', delta: 0.1 }))

    this.drawSectionLine(panel.x, panel.y + 72, panel.width)
    this.drawLabel('MODE', panel.x + 16, panel.y + 98)
    const modeY = panel.y + 112
    const modeWidth = (panel.width - 32) / 3
    ;(['flex', 'grid', 'free'] as const).forEach((mode, index) => {
      const box = { x: panel.x + 16 + modeWidth * index, y: modeY, width: modeWidth, height: 33 }
      this.drawButton(box, mode.toUpperCase(), controls.mode === mode)
      this.addControl(box, () => ({ type: 'mode', mode }))
    })

    this.drawSectionLine(panel.x, panel.y + 164, panel.width)
    this.drawSlider('GAP', panel.x + 16, panel.y + 188, panel.width - 32, controls.gap, 8, 36, 'gap')
    this.drawSlider('PADDING', panel.x + 16, panel.y + 244, panel.width - 32, controls.padding, 16, 56, 'padding')

    let cursorY = panel.y + 300
    if (controls.mode === 'flex') {
      this.drawLabel('DIRECTION', panel.x + 16, cursorY)
      const half = (panel.width - 32) / 2
      const row = { x: panel.x + 16, y: cursorY + 14, width: half, height: 33 }
      const column = { x: panel.x + 16 + half, y: cursorY + 14, width: half, height: 33 }
      this.drawButton(row, 'ROW', controls.flexDirection === 'row')
      this.drawButton(column, 'COLUMN', controls.flexDirection === 'column')
      this.addControl(row, () => ({ type: 'direction', value: 'row' }))
      this.addControl(column, () => ({ type: 'direction', value: 'column' }))
      cursorY += 72
    } else if (controls.mode === 'grid') {
      this.drawLabel('GRID COLUMNS', panel.x + 16, cursorY)
      const minus = { x: panel.x + 16, y: cursorY + 14, width: 36, height: 33 }
      const plus = { x: panel.x + panel.width - 52, y: cursorY + 14, width: 36, height: 33 }
      this.drawButton(minus, '-', false)
      this.drawButton(plus, '+', false)
      context.fillStyle = '#f7f9f6'
      context.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace'
      context.fillText(`${controls.gridColumns}`, panel.x + panel.width / 2 - 4, cursorY + 36)
      this.addControl(minus, () => ({ type: 'gridColumns', value: controls.gridColumns - 1 }))
      this.addControl(plus, () => ({ type: 'gridColumns', value: controls.gridColumns + 1 }))
      cursorY += 72
    }

    this.drawSectionLine(panel.x, panel.y + cursorY - panel.y + 6, panel.width)
    this.drawLabel('SELECTION', panel.x + 16, cursorY + 30)
    const selected = selection.selectedId ? scene.nodes[selection.selectedId] : undefined
    const label = selected?.payload && 'title' in selected.payload ? selected.payload.title : 'No node selected'
    context.fillStyle = '#f7f9f6'
    context.font = '600 14px system-ui, sans-serif'
    this.drawEllipsis(label, panel.x + 16, cursorY + 58, panel.width - 32)

    const reset = { x: panel.x + 16, y: panel.y + panel.height - 50, width: panel.width - 32, height: 34 }
    this.drawButton(reset, 'RESET SCENE', false)
    this.addControl(reset, () => ({ type: 'reset' }))
  }

  private drawSlider(
    label: string,
    x: number,
    y: number,
    width: number,
    value: number,
    min: number,
    max: number,
    type: 'gap' | 'padding',
  ): void {
    const context = this.context
    this.drawLabel(label, x, y)
    context.fillStyle = '#f7f9f6'
    context.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace'
    const display = `${value}px`
    context.fillText(display, x + width - context.measureText(display).width, y)
    const track = { x, y: y + 14, width, height: 18 }
    context.fillStyle = 'rgba(237, 244, 239, 0.18)'
    this.roundRect(track.x, track.y + 6, track.width, 5, 3)
    context.fill()
    const ratio = (value - min) / (max - min)
    context.fillStyle = '#8fdbb1'
    this.roundRect(track.x, track.y + 6, track.width * ratio, 5, 3)
    context.fill()
    context.beginPath()
    context.arc(track.x + track.width * ratio, track.y + 8.5, 8, 0, Math.PI * 2)
    context.fill()
    this.addControl(track, (point) => ({
      type,
      value: Math.round(clamp((point.x - track.x) / track.width, 0, 1) * (max - min) + min),
    }))
  }

  private drawButton(box: LayoutBox, label: string, active: boolean): void {
    const context = this.context
    this.roundRect(box.x, box.y, box.width, box.height, 4)
    context.fillStyle = active ? '#8fdbb1' : 'transparent'
    context.fill()
    context.lineWidth = 1
    context.strokeStyle = 'rgba(237, 244, 239, 0.2)'
    context.stroke()
    context.fillStyle = active ? '#11161c' : '#edf4ef'
    context.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
    const textWidth = context.measureText(label).width
    context.fillText(label, box.x + (box.width - textWidth) / 2, box.y + 21)
  }

  private drawSectionLine(x: number, y: number, width: number): void {
    const context = this.context
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + width, y)
    context.lineWidth = 1
    context.strokeStyle = 'rgba(237, 244, 239, 0.12)'
    context.stroke()
  }

  private drawLabel(label: string, x: number, y: number): void {
    const context = this.context
    context.fillStyle = '#aebac4'
    context.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.fillText(label, x, y)
  }

  private drawEllipsis(text: string, x: number, y: number, maxWidth: number): void {
    const context = this.context
    if (context.measureText(text).width <= maxWidth) {
      context.fillText(text, x, y)
      return
    }

    let result = text
    while (result && context.measureText(`${result}...`).width > maxWidth) {
      result = result.slice(0, -1)
    }
    context.fillText(`${result}...`, x, y)
  }

  private drawWrappedText(
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    fontSize: number,
    lineHeight: number,
    color: string,
    weight: number,
  ): number {
    const context = this.context
    context.font = `${weight} ${fontSize}px system-ui, sans-serif`
    context.fillStyle = color
    const words = text.split(/\s+/)
    const lines: string[] = []
    let line = ''
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    })
    if (line) lines.push(line)

    const height = fontSize * lineHeight
    lines.forEach((value, index) => context.fillText(value, x, y + index * height))
    return y + lines.length * height
  }

  private roundRect(x: number, y: number, width: number, height: number, radius: number): void {
    this.context.beginPath()
    this.context.roundRect(x, y, width, height, radius)
  }

  private addControl(box: LayoutBox, resolve: (point: Point) => CanvasControlAction): void {
    this.controlHits.push({ box, resolve })
  }
}
