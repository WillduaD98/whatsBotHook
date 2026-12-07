// Baja el historial hasta el final una sola vez por chat abierto (no cada vez que llega un mensaje). Mismo orden de
// efectos que antes en ChatWindow.
import { useEffect, useRef } from 'react';
import type { AutoScrollInput } from '../../types/chat.types';

/** Ancla al final del historial; se baja hasta ella la primera vez que cambian los mensajes de cada chat. */
export function useAutoScroll(input: AutoScrollInput) {
  const { waId, messages } = input;
  const endRef = useRef<HTMLDivElement>(null);
  const hasScrolledRef = useRef(false);

  useEffect(() => {
    hasScrolledRef.current = false;
  }, [waId]);

  useEffect(() => {
    if (hasScrolledRef.current) return;
    endRef.current?.scrollIntoView({ behavior: 'auto' });
    hasScrolledRef.current = true;
  }, [messages]);

  return endRef;
}
