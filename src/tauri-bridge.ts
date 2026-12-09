import { convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen, type UnlistenFn } from '@tauri-apps/api/event';

// Maintains the existing renderer API while native commands are ported in stages.
if ('__TAURI_INTERNALS__' in window) {
  type EventSubscription = {
    callbacks: Set<(value: unknown) => void>;
    unlisten?: UnlistenFn;
  };
  const listeners = new Map<string, EventSubscription>();
  window.talk = {
    invoke: (action: string, data?: unknown) => tauriInvoke('dispatch', { action, data }),
    getPathForFile: (file: File) => (file as File & { path?: string }).path || '',
    getMediaSrc: (path: string) => convertFileSrc(path),
    on: (name: string, callback: (value: never) => void) => {
      let subscription = listeners.get(name);
      if (!subscription) {
        const created: EventSubscription = { callbacks: new Set() };
        subscription = created;
        listeners.set(name, created);
        const pending = tauriListen(`talk:${name}`, event => {
          if (listeners.get(name) !== created) return;
          for (const listener of created.callbacks) listener(event.payload);
        });
        void pending.then(stop => {
          if (listeners.get(name) !== created || !created.callbacks.size) {
            stop();
            return;
          }
          created.unlisten = stop;
        }).catch(error => {
          if (listeners.get(name) === created) listeners.delete(name);
          console.error(`No se pudo escuchar el evento Tauri «${name}»:`, error);
        });
      }
      const active = subscription;
      if (!active) return () => {};
      const callbacks = active.callbacks;
      callbacks.add(callback as (value: unknown) => void);
      return () => {
        callbacks.delete(callback as (value: unknown) => void);
        if (!callbacks.size && listeners.get(name) === active) {
          listeners.delete(name);
          active.unlisten?.();
        }
      };
    },
  };
}
