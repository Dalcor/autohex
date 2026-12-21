import { useSyncExternalStore } from 'react';

const subscribe = () => () => undefined;

/** false під час серверного рендера і гідратації, true — коли React уже керує сторінкою. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
