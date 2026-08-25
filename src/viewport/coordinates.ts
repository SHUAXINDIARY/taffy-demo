import type { LayoutBox } from '../scene/types'

export type ViewportCamera = {
  x: number
  y: number
  zoom: number
}

export type Point = {
  x: number
  y: number
}

export const IDENTITY_CAMERA: ViewportCamera = { x: 0, y: 0, zoom: 1 }

export const worldToScreen = (box: LayoutBox, camera: ViewportCamera): LayoutBox => ({
  x: box.x * camera.zoom + camera.x,
  y: box.y * camera.zoom + camera.y,
  width: box.width * camera.zoom,
  height: box.height * camera.zoom,
})

export const screenToWorld = (point: Point, camera: ViewportCamera): Point => ({
  x: (point.x - camera.x) / camera.zoom,
  y: (point.y - camera.y) / camera.zoom,
})

export const clampZoom = (zoom: number): number => Math.min(1.75, Math.max(0.55, zoom))

export const pointInBox = (point: Point, box: LayoutBox): boolean =>
  point.x >= box.x &&
  point.x <= box.x + box.width &&
  point.y >= box.y &&
  point.y <= box.y + box.height
