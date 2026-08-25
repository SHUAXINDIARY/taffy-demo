import { useCallback, useEffect, useRef, type PointerEvent, type WheelEvent } from 'react'
import { TaffyLayoutEngine } from './layout/taffyLayout'
import { CanvasRenderer, type CanvasControlAction } from './render/canvasRenderer'
import {
  changeMode,
  createSampleScene,
  moveFreeNode,
  updateControls,
} from './scene/sampleScene'
import type { LayoutBox, SceneDocument, SceneNode, SelectionState } from './scene/types'
import {
  clampZoom,
  IDENTITY_CAMERA,
  pointInBox,
  screenToWorld,
  type Point,
  type ViewportCamera,
} from './viewport/coordinates'
import { useStageSize } from './viewport/useStageSize'
import './App.css'

type DragState = {
  id: string
  startPoint: Point
  startInset: Point
}

type PanState = {
  pointerId: number
  startPoint: Point
  startCamera: ViewportCamera
}

const INITIAL_SELECTION: SelectionState = {
  selectedId: 'hero',
  hoveredId: null,
}

const getInset = (node: SceneNode): Point => {
  const inset = node.style.inset as { left?: number; top?: number } | undefined
  return {
    x: typeof inset?.left === 'number' ? inset.left : 0,
    y: typeof inset?.top === 'number' ? inset.top : 0,
  }
}

const getSize = (node: SceneNode): Point => {
  const size = node.style.size as { width?: number; height?: number } | undefined
  return {
    x: typeof size?.width === 'number' ? size.width : 0,
    y: typeof size?.height === 'number' ? size.height : 0,
  }
}

const clampFreeNodesToStage = (
  scene: SceneDocument,
  stageSize: { width: number; height: number },
): SceneDocument => {
  if (scene.controls.mode !== 'free' || !stageSize.width || !stageSize.height) return scene

  const compact = stageSize.width < 900
  const rightInset = compact ? 20 : 332
  const bottomInset = compact ? 20 : 32
  let nextScene = scene

  Object.values(scene.nodes).forEach((node) => {
    if (node.renderer === 'group' || node.payload?.kind === 'beacon') return
    const inset = getInset(node)
    const size = getSize(node)
    const left = Math.min(Math.max(0, stageSize.width - rightInset - size.x), inset.x)
    const top = Math.min(Math.max(0, stageSize.height - bottomInset - size.y), inset.y)
    if (left !== inset.x || top !== inset.y) {
      nextScene = moveFreeNode(nextScene, node.id, left, top)
    }
  })

  return nextScene
}

function App() {
  const stageRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef(new TaffyLayoutEngine())
  const rendererRef = useRef<CanvasRenderer | null>(null)
  const sceneRef = useRef<SceneDocument>(createSampleScene())
  const selectionRef = useRef<SelectionState>(INITIAL_SELECTION)
  const cameraRef = useRef<ViewportCamera>({ ...IDENTITY_CAMERA })
  const boxesRef = useRef<ReadonlyMap<string, LayoutBox>>(new Map())
  const frameRef = useRef<number | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const panRef = useRef<PanState | null>(null)

  const scheduleFrame = useCallback((): void => {
    if (frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      const stage = stageRef.current
      const renderer = rendererRef.current
      if (!stage || !renderer) return

      const bounds = stage.getBoundingClientRect()
      if (bounds.width <= 0 || bounds.height <= 0) return
      renderer.resize(Math.round(bounds.width), Math.round(bounds.height))
      const boxes = engineRef.current.sync(sceneRef.current, {
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      })
      boxesRef.current = boxes
      renderer.render({
        scene: sceneRef.current,
        boxes,
        selection: selectionRef.current,
        camera: cameraRef.current,
      })
    })
  }, [])

  const cancelScheduledFrame = useCallback((): void => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current)
    frameRef.current = null
  }, [])

  const clampSceneForStage = useCallback((size: { width: number; height: number }): void => {
    sceneRef.current = clampFreeNodesToStage(sceneRef.current, size)
  }, [])
  const stageSize = useStageSize(stageRef, clampSceneForStage)

  useEffect(() => {
    const canvas = canvasRef.current
    const engine = engineRef.current
    if (!canvas) return undefined

    const renderer = new CanvasRenderer(canvas)
    rendererRef.current = renderer
    scheduleFrame()
    return () => {
      renderer.dispose()
      rendererRef.current = null
      engine.clear()
    }
  }, [scheduleFrame])

  useEffect(() => {
    scheduleFrame()
  }, [scheduleFrame, stageSize])

  useEffect(() => cancelScheduledFrame, [cancelScheduledFrame])

  const updateScene = useCallback(
    (updater: (scene: SceneDocument) => SceneDocument): void => {
      sceneRef.current = updater(sceneRef.current)
      scheduleFrame()
    },
    [scheduleFrame],
  )

  const updateSelection = useCallback(
    (updater: (selection: SelectionState) => SelectionState): void => {
      selectionRef.current = updater(selectionRef.current)
      scheduleFrame()
    },
    [scheduleFrame],
  )

  const getStagePoint = useCallback((clientX: number, clientY: number): Point | null => {
    const stage = stageRef.current
    if (!stage) return null
    const bounds = stage.getBoundingClientRect()
    return { x: clientX - bounds.left, y: clientY - bounds.top }
  }, [])

  const hitSceneNode = useCallback((point: Point): string | null => {
    const worldPoint = screenToWorld(point, cameraRef.current)
    const nodes = Object.values(sceneRef.current.nodes)
      .filter((node) => node.renderer === 'canvas' && node.payload?.kind !== 'beacon')
      .reverse()

    return (
      nodes.find((node) => {
        const box = boxesRef.current.get(node.id)
        return box ? pointInBox(worldPoint, box) : false
      })?.id ?? null
    )
  }, [])

  const setCameraZoom = useCallback(
    (nextZoom: number, anchor?: Point): void => {
      const stage = stageRef.current
      if (!stage) return
      const bounds = stage.getBoundingClientRect()
      const zoom = clampZoom(nextZoom)
      const pivot = anchor ?? { x: bounds.width / 2, y: bounds.height / 2 }
      const worldPivot = screenToWorld(pivot, cameraRef.current)
      cameraRef.current = {
        x: pivot.x - worldPivot.x * zoom,
        y: pivot.y - worldPivot.y * zoom,
        zoom,
      }
      scheduleFrame()
    },
    [scheduleFrame],
  )

  const applyControlAction = useCallback(
    (action: CanvasControlAction): void => {
      if (action.type === 'zoom') {
        setCameraZoom(cameraRef.current.zoom + action.delta)
        return
      }
      if (action.type === 'reset') {
        sceneRef.current = createSampleScene()
        selectionRef.current = INITIAL_SELECTION
        cameraRef.current = { ...IDENTITY_CAMERA }
        scheduleFrame()
        return
      }
      if (action.type === 'mode') {
        updateScene((scene) => changeMode(scene, action.mode))
        return
      }
      if (action.type === 'gap') {
        updateScene((scene) => updateControls(scene, { gap: action.value }))
        return
      }
      if (action.type === 'padding') {
        updateScene((scene) => updateControls(scene, { padding: action.value }))
        return
      }
      if (action.type === 'direction') {
        updateScene((scene) => updateControls(scene, { flexDirection: action.value }))
        return
      }
      updateScene((scene) =>
        updateControls(scene, { gridColumns: Math.min(16, Math.max(8, action.value)) }),
      )
    },
    [scheduleFrame, setCameraZoom, updateScene],
  )

  const beginNodeDrag = useCallback(
    (id: string, point: Point): void => {
      if (sceneRef.current.controls.mode !== 'free') return
      const node = sceneRef.current.nodes[id]
      if (!node) return
      dragRef.current = {
        id,
        startPoint: screenToWorld(point, cameraRef.current),
        startInset: getInset(node),
      }
    },
    [],
  )

  const moveNodeDrag = useCallback(
    (point: Point): void => {
      const drag = dragRef.current
      if (!drag) return
      const current = screenToWorld(point, cameraRef.current)
      const stage = stageRef.current
      const box = boxesRef.current.get(drag.id)
      const bounds = stage?.getBoundingClientRect()
      const compact = Boolean(bounds && bounds.width < 900)
      const rightInset = compact ? 20 : 332
      const bottomInset = compact ? 20 : 32
      const nextLeft = drag.startInset.x + current.x - drag.startPoint.x
      const nextTop = drag.startInset.y + current.y - drag.startPoint.y
      const maxLeft = bounds && box ? Math.max(0, bounds.width - rightInset - box.width) : nextLeft
      const maxTop = bounds && box ? Math.max(0, bounds.height - bottomInset - box.height) : nextTop
      updateScene((scene) =>
        moveFreeNode(
          scene,
          drag.id,
          Math.min(maxLeft, nextLeft),
          Math.min(maxTop, nextTop),
        ),
      )
    },
    [updateScene],
  )

  const handlePointerDown = (event: PointerEvent<HTMLElement>): void => {
    const point = getStagePoint(event.clientX, event.clientY)
    const renderer = rendererRef.current
    if (!point || !renderer) return

    const control = renderer.getControlAction(point)
    if (control) {
      applyControlAction(control)
      return
    }
    if (renderer.isControlPanel(point)) return

    const id = hitSceneNode(point)
    updateSelection((selection) => ({ ...selection, selectedId: id }))
    event.currentTarget.setPointerCapture(event.pointerId)
    if (id && sceneRef.current.controls.mode === 'free') {
      beginNodeDrag(id, point)
      return
    }
    panRef.current = {
      pointerId: event.pointerId,
      startPoint: point,
      startCamera: { ...cameraRef.current },
    }
  }

  const handlePointerMove = (event: PointerEvent<HTMLElement>): void => {
    const point = getStagePoint(event.clientX, event.clientY)
    if (!point) return
    const pan = panRef.current
    if (dragRef.current) {
      moveNodeDrag(point)
      return
    }
    if (pan?.pointerId === event.pointerId) {
      cameraRef.current = {
        ...cameraRef.current,
        x: pan.startCamera.x + point.x - pan.startPoint.x,
        y: pan.startCamera.y + point.y - pan.startPoint.y,
      }
      scheduleFrame()
      return
    }

    const renderer = rendererRef.current
    if (!renderer || renderer.isControlPanel(point)) return
    const hoveredId = hitSceneNode(point)
    if (selectionRef.current.hoveredId !== hoveredId) {
      updateSelection((selection) => ({ ...selection, hoveredId }))
    }
  }

  const handlePointerUp = (event: PointerEvent<HTMLElement>): void => {
    dragRef.current = null
    if (panRef.current?.pointerId === event.pointerId) panRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleWheel = (event: WheelEvent<HTMLElement>): void => {
    event.preventDefault()
    const point = getStagePoint(event.clientX, event.clientY)
    if (!point || rendererRef.current?.isControlPanel(point)) return
    setCameraZoom(cameraRef.current.zoom - event.deltaY * 0.001, point)
  }

  return (
    <main
      ref={stageRef}
      className="stage"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <canvas ref={canvasRef} className="stage-canvas" aria-label="Taffy canvas layout demo" />
    </main>
  )
}

export default App
