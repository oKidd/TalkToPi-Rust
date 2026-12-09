import { getCurrentWindow } from '@tauri-apps/api/window';

const isTauri = '__TAURI_INTERNALS__' in window;
const splash = document.getElementById('boot-splash');

function invokeWindowAction(action: 'window:close' | 'window:minimize' | 'window:maximize') {
  if (isTauri) {
    const current = getCurrentWindow();
    const operation = action === 'window:close' ? current.close()
      : action === 'window:minimize' ? current.minimize()
      : current.toggleMaximize();
    void operation.catch(console.error);
  } else {
    void (window as any).talk?.invoke(action).catch(console.error);
  }
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-window-action]')) {
  button.addEventListener('click', event => {
    event.stopPropagation();
    const action = button.dataset.windowAction;
    if (action === 'close' || action === 'minimize' || action === 'maximize') {
      invokeWindowAction(`window:${action}`);
    }
  });
}

document.querySelector('.boot-window-bar')?.addEventListener('dblclick', event => {
  if (!(event.target as HTMLElement).closest('button')) invokeWindowAction('window:maximize');
});

if (isTauri && splash) {
  void (async () => {
    try {
      await Promise.all([
        document.fonts.load('400 23px "Paytone One"'),
        document.fonts.load('500 10px "DM Sans"'),
      ]);
    } catch {
      // Show the system-font splash if a packaged font cannot be loaded.
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    try {
      await getCurrentWindow().show();
    } catch (error) {
      console.error('No se pudo mostrar la ventana principal:', error);
    }
  })();
}
