import { useLayoutEffect, useState, type RefObject } from 'react'
import type { StageSize } from '../layout/taffyLayout'

const EMPTY_SIZE: StageSize = { width: 0, height: 0 }

export const useStageSize = (
  ref: RefObject<HTMLElement | null>,
  onSizeChange?: (size: StageSize) => void,
): StageSize => {
  const [size, setSize] = useState<StageSize>(EMPTY_SIZE)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return undefined

    const observe = (): void => {
      const { width, height } = element.getBoundingClientRect()
      const nextSize = { width: Math.round(width), height: Math.round(height) }
      setSize(nextSize)
      onSizeChange?.(nextSize)
    }

    observe()
    const observer = new ResizeObserver(observe)
    observer.observe(element)
    return () => observer.disconnect()
  }, [onSizeChange, ref])

  return size
}
