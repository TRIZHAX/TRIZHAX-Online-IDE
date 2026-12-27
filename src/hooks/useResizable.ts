import { useCallback, useRef, useState } from 'react';

interface UseResizableOptions {
  initial: number;
  min: number;
  max: number;
  direction: 'horizontal' | 'vertical';
  reverse?: boolean;
  onCommit?: (size: number) => void;
}

export function useResizable({
  initial,
  min,
  max,
  direction,
  reverse = false,
  onCommit,
}: UseResizableOptions) {
  const [size, setSize] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const startPosRef = useRef(0);
  const startSizeRef = useRef(initial);

  const clamp = useCallback((v: number) => Math.min(max, Math.max(min, v)), [min, max]);

  const onPointerDown = useCallback(
    (ev: React.PointerEvent<HTMLElement>) => {
      ev.preventDefault();
      const target = ev.currentTarget;
      target.setPointerCapture?.(ev.pointerId);
      startPosRef.current = direction === 'horizontal' ? ev.clientX : ev.clientY;
      startSizeRef.current = size;
      setDragging(true);

      const handleMove = (moveEv: PointerEvent) => {
        const current = direction === 'horizontal' ? moveEv.clientX : moveEv.clientY;
        const delta = (current - startPosRef.current) * (reverse ? -1 : 1);
        setSize(clamp(startSizeRef.current + delta));
      };

      const handleUp = (upEv: PointerEvent) => {
        const current = direction === 'horizontal' ? upEv.clientX : upEv.clientY;
        const delta = (current - startPosRef.current) * (reverse ? -1 : 1);
        const finalSize = clamp(startSizeRef.current + delta);
        setSize(finalSize);
        setDragging(false);
        onCommit?.(finalSize);
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [clamp, direction, onCommit, reverse, size]
  );

  return { size, setSize, dragging, onPointerDown };
}
