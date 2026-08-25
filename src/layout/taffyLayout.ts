import { TaffyTree, type NodeId, type StyleInput } from '@taffyjs/wasm'
import type { LayoutBox, SceneDocument, SceneNode } from '../scene/types'

export type StageSize = {
  width: number
  height: number
}

export class TaffyLayoutEngine {
  private readonly tree = new TaffyTree()
  private readonly nodeIds = new Map<string, NodeId>()
  private readonly boxes = new Map<string, LayoutBox>()

  constructor() {
    this.tree.enableRounding()
  }

  sync(scene: SceneDocument, stageSize: StageSize): ReadonlyMap<string, LayoutBox> {
    const activeIds = new Set<string>()
    const root = this.reconcileNode(scene.rootId, scene, stageSize, activeIds)

    for (const [id, node] of this.nodeIds) {
      if (!activeIds.has(id)) {
        this.tree.remove(node)
        this.nodeIds.delete(id)
      }
    }

    this.tree.computeLayout({
      root,
      availableSpace: stageSize,
    })

    this.boxes.clear()
    this.collectBoxes(scene.rootId, scene, 0, 0)
    return this.boxes
  }

  getNodeId(id: string): NodeId | undefined {
    return this.nodeIds.get(id)
  }

  updateNodeStyle(id: string, patch: StyleInput): void {
    const node = this.nodeIds.get(id)
    if (node) this.tree.updateStyle(node, patch)
  }

  clear(): void {
    this.tree.clear()
    this.nodeIds.clear()
    this.boxes.clear()
  }

  private reconcileNode(
    id: string,
    scene: SceneDocument,
    stageSize: StageSize,
    activeIds: Set<string>,
  ): NodeId {
    const sceneNode = scene.nodes[id]
    if (!sceneNode) throw new Error(`Missing scene node: ${id}`)

    activeIds.add(id)
    const childIds = sceneNode.children.map((childId) =>
      this.reconcileNode(childId, scene, stageSize, activeIds),
    )
    const style = this.resolveStyle(sceneNode, scene.rootId, stageSize)
    const existing = this.nodeIds.get(id)

    if (existing) {
      this.tree.updateStyle(existing, style)
      this.tree.setChildren(existing, childIds)
      return existing
    }

    const node = childIds.length
      ? this.tree.newWithChildren(childIds, style)
      : this.tree.newLeaf(style)
    this.nodeIds.set(id, node)
    return node
  }

  private resolveStyle(
    node: SceneNode,
    rootId: string,
    stageSize: StageSize,
  ): StyleInput {
    if (node.id !== rootId) return node.style

    const compact = stageSize.width < 900
    const requestedPadding = typeof node.style.padding === 'number' ? node.style.padding : 32
    return {
      ...node.style,
      size: stageSize,
      padding: {
        left: requestedPadding,
        right: compact ? requestedPadding : Math.max(requestedPadding, 332),
        top: compact ? Math.max(requestedPadding, 142) : requestedPadding,
        bottom: requestedPadding,
      },
    }
  }

  private collectBoxes(
    id: string,
    scene: SceneDocument,
    parentX: number,
    parentY: number,
  ): void {
    const node = this.nodeIds.get(id)
    const sceneNode = scene.nodes[id]
    if (!node || !sceneNode) return

    const layout = this.tree.getLayout(node)
    const box = {
      x: parentX + layout.location.x,
      y: parentY + layout.location.y,
      width: layout.size.width,
      height: layout.size.height,
    }
    this.boxes.set(id, box)

    sceneNode.children.forEach((child) =>
      this.collectBoxes(child, scene, box.x, box.y),
    )
  }
}
