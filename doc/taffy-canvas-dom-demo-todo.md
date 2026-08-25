# Taffy Canvas-only Visual Demo TODO

## Goal

Build a full-viewport visual editor in which `@taffyjs/wasm` is the only layout
engine and a single Canvas 2D renderer paints every visible element. React owns
the Canvas lifecycle only; it does not render scene cards, controls, or text.

The Canvas is the final rendering surface. Taffy calculates every scene box,
then the renderer consumes those boxes for drawing and pointer hit testing:

```text
Scene model -> TaffyTree -> absolute layout map -> Canvas renderer + hit map
```

## Execution Status

Completed on 2026-08-25 for desktop viewports. The implementation uses a static
WASM import because the editor is the first screen; dynamic loading and its
error state are therefore not part of this runtime path.

- [x] `pnpm lint` completed without warnings.
- [x] `pnpm build` completed with TypeScript checking and Vite production
  bundling.
- [x] Browser verification confirmed a 1280 x 720 full stage with a 2560 x
  1440 Canvas backing store at DPR 2, no page overflow, and Canvas-only cards,
  controls, labels, edges, and hit regions.
- [x] Flex, Grid, and Free modes were exercised. Grid track controls and Free
  drag coordinates update the shared scene model; dragged nodes remain in the
  visible work area after a desktop resize.
- [x] A direct Taffy stress check computed 30 layout passes for 100 leaves plus
  the root in 4.96 ms.
- [x] Mobile viewport behavior is explicitly out of scope for this
  implementation.

## Constraints

- [x] Use `@taffyjs/wasm` as the single source of layout geometry. Do not use
  CSS Flexbox or CSS Grid for scene-node placement.
- [x] Keep the stage at `100vw x 100dvh` and prevent page scrolling.
- [x] Render the Canvas at `devicePixelRatio`, but store Taffy dimensions in
  CSS pixels.
- [x] Keep the Taffy tree and computed layouts in refs rather than React state
  that changes every animation frame.
- [x] Use one coordinate conversion path for Canvas drawing, pointer hit
  testing, camera transforms, and dragging.
- [x] Keep all visible scene content and editor controls in Canvas; pointer
  events are translated through Canvas hit regions into scene updates.

## Phase 1: Replace the starter page

- [x] Replace the Vite starter content in `src/App.tsx` with a `Stage` view.
- [x] Reset the starter page CSS so `html`, `body`, and `#root` fill the
  viewport with no fixed-width wrapper.
- [x] Add the visual stage markup:

  ```tsx
  <main className="stage">
    <canvas ref={canvasRef} className="stage-canvas" aria-label="Taffy canvas layout demo" />
  </main>
  ```

- [x] Make `.stage` `position: relative`, `width: 100vw`, `height: 100dvh`,
  and `overflow: hidden`.
- [x] Make the Canvas fill the stage with no overlaid DOM scene layer.
- [x] Draw scene cards, the Canvas HUD, and the inspector in the Canvas paint
  order so their visual stacking is explicit.

**Acceptance:** resizing the browser never reveals the old centered Vite
layout, scrollbars, or an uncovered viewport edge.

## Phase 2: Define a renderer-independent scene model

- [x] Create `src/scene/types.ts` with a serializable scene node shape.

  ```ts
  type SceneNode = {
    id: string
  renderer: 'canvas' | 'group'
    style: StyleInput
    children?: string[]
    payload: CanvasPayload | CanvasCardPayload
  }
  ```

- [x] Keep Taffy `NodeId` values out of React props and serialized scene data.
  They belong only to the layout adapter.
- [x] Add a small sample scene with one Flex root, Canvas cards, a Canvas-only
  beacon, and Canvas-rendered connection lines.
- [x] Give every scene node a stable string `id`; do not use array indices.
- [x] Define a `SelectionState` separately from the scene model so selection,
  hover, and drag state do not require rebuilding the Taffy tree.

**Acceptance:** removing, moving, or adding a scene node can be represented as
a data change without depending on React element order.

## Phase 3: Build the Taffy layout adapter

- [x] Create `src/layout/taffyLayout.ts`.
- [x] Instantiate exactly one `TaffyTree` for the active stage and hold it in a
  `useRef` from the stage component.
- [x] Maintain `Map<string, NodeId>` for scene IDs and `Map<string, Rect>` for
  absolute computed boxes.
- [x] On initial load, construct children before their parent by calling
  `newLeaf()` and `newWithChildren()`.
- [x] For later mutations, reconcile the tree with `setChildren()`,
  `updateStyle()`, and `remove()` rather than recreating every node.
- [x] Call `computeLayout({ root, availableSpace })` with the stage's current
  CSS-pixel width and height.
- [x] Walk the scene tree after each calculation. `getLayout(node).location`
  is relative to its parent, so accumulate ancestor positions to build each
  absolute box.
- [x] Expose one result shape for both renderers:

  ```ts
  type LayoutBox = {
    x: number
    y: number
    width: number
    height: number
  }
  ```

- [x] Schedule layout with a `requestAnimationFrame` dirty flag. A burst of
  style edits, resize notifications, or drag events must produce at most one
  compute-and-render pass per frame.

**Acceptance:** one computed `LayoutBox` map draws every visible scene node and
supports Canvas hit testing without consulting browser layout measurements.

## Phase 4: Implement the Canvas renderer

- [x] Create `src/render/canvasRenderer.ts` with `resize`, `render`, and
  `dispose` functions.
- [x] Watch the stage with `ResizeObserver`; do not derive stage dimensions
  directly from `window.innerWidth`.
- [x] On resize, set the Canvas backing-store dimensions to
  `round(cssSize * devicePixelRatio)` while keeping its CSS size equal to the
  stage size.
- [x] Reset the context transform before every frame and apply DPR exactly
  once.
- [x] Draw a simple grid, scene bounds, Canvas nodes, connection lines, and a
  selected-node outline from the shared absolute layout map.
- [x] Keep Canvas drawing side-effect free: it receives scene data, boxes,
  selection state, and a viewport transform and returns no layout data.
- [x] Clear only the visible viewport each frame; do not allow stale pixels
  after resize or camera movement.

**Acceptance:** Canvas output is sharp on high-DPR displays, fills the entire
stage, and every painted element matches its Taffy box exactly.

## Phase 5: Render Canvas content from Taffy boxes

- [x] Extend `src/render/canvasRenderer.ts` to paint Canvas cards, wrapped
  text, badges, traces, the Canvas HUD, and a Canvas-only beacon.
- [x] For every `renderer: 'canvas'` node, draw `x`, `y`, `width`, and `height`
  directly from its `LayoutBox`.
- [x] Keep styling inside the Canvas renderer: color, typography, clipping,
  borders, and shadows do not depend on HTML scene elements.
- [x] Keep stable scene IDs in the Canvas hit map so selection and Free dragging
  remain valid after adjacent layout nodes update.
- [x] Handle Canvas pointer events in `App.tsx`; controls and cards are resolved
  through Canvas hit regions before scene gestures begin.
- [x] Draw a visible selected state within the Canvas card paint pass.

**Acceptance:** every visible card and control is painted by Canvas, and a
pointer selects or drags the Canvas element represented by the same Taffy box.

## Phase 6: Add layout editing modes

- [x] Draw a compact Canvas inspector with `Flex`, `Grid`, and `Free` modes.
- [x] In Flex mode, edit `display`, `flexDirection`, `gap`, `padding`,
  `justifyContent`, `alignItems`, and child flex factors through Taffy style
  updates.
- [x] In Grid mode, edit grid display, track definitions, gap, and child grid
  placement through Taffy style updates.
- [x] In Free mode, set a child to `Position.Absolute` and update its `inset`
  coordinates during dragging. Do not change only CSS `left` and `top`.
- [x] For all property changes, update the scene model first, then sync Taffy,
  then render the new shared layout result.
- [x] Provide reset-to-sample-scene behavior to simplify manual testing.

**Acceptance:** switching modes changes every Canvas card geometry via one
Taffy recomputation, with no competing CSS layout behavior.

## Phase 7: Coordinate and gesture handling

- [x] Add `src/viewport/coordinates.ts` with `screenToWorld()` and
  `worldToScreen()` helpers.
- [x] Start with an identity camera: CSS pixels equal Taffy layout pixels.
- [x] Add pan and zoom only after identity layout is stable.
- [x] When zoom is enabled, calculate Taffy layout in world units and apply the
  same camera transform to Canvas drawing, hit testing, and drag deltas.
- [x] Paint Canvas text in world coordinates so it follows the same camera
  transform as its Taffy-controlled card.
- [x] Use pointer capture on the stage for Canvas drags, and release capture
  on `pointerup` and `pointercancel`.

**Acceptance:** at identity zoom, a pointer at `(x, y)` selects the Canvas
element represented by its Taffy box. After camera support is added, this
invariant remains true.

## Phase 8: Loading and runtime behavior

- [x] Use a static `import { TaffyTree } from '@taffyjs/wasm'` when the editor
  is the first screen.
- [x] Use `await import('@taffyjs/wasm')` only when the editor is entered on
  demand and a loading state is useful.
- [x] Do not add a Taffy-specific WASM loader or fetch a separate `.wasm`
  asset. The package handles browser initialization through the module graph.
- [x] Verify the Vite production build resolves the package's browser export.
- [x] Dynamic import loading/error state is not applicable: the editor is the
  initial screen and uses the verified static import path.

**Acceptance:** the app works from Vite development and production builds with
no custom WASM URL, worker, `SharedArrayBuffer`, or cross-origin-isolation
configuration.

## Phase 9: Verification checklist

- [x] Run TypeScript checking and production build.
- [x] Verify a desktop viewport screenshot for full viewport coverage. Mobile
  viewport behavior is out of scope for this implementation.
- [x] Verify DPR-aware Canvas output. The browser test ran at DPR 2 with a
  2560 x 1440 backing store for a 1280 x 720 stage; the same resize path scales
  directly to DPR 1.
- [x] Resize continuously and confirm no stale layout, layout flicker, or
  unbounded render loop occurs.
- [x] Drag a Free-mode node and verify its final position persists after resize.
- [x] Change a Flex or Grid property and verify all Canvas elements redraw from
  the same layout pass.
- [x] Verify Canvas control hit testing for mode changes, zoom, sliders, reset,
  and Canvas card selection/Free dragging.
- [x] Test a scene with at least 100 nodes and ensure dragging updates remain
  responsive.

## Proposed file layout

```text
src/
  App.tsx
  App.css
  scene/
    sampleScene.ts
    types.ts
  layout/
    taffyLayout.ts
  render/
    canvasRenderer.ts
  viewport/
    coordinates.ts
    useStageSize.ts
```

## Reference

- `@taffyjs/wasm` loading behavior and browser-bundler requirements:
  https://hyfdev.github.io/taffyjs/wasm/#loading
