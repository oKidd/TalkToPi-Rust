import { getCurrentWindow } from '@tauri-apps/api/window';
import { useLanguage } from './i18n';

export default function WindowBar({title='TalkToPi'}:{title?:string}) {
  const {t}=useLanguage();
  const control = (action: 'minimize' | 'maximize' | 'close') => {
    if('__TAURI_INTERNALS__' in window){
      const current=getCurrentWindow();
      const operation=action==='minimize'?current.minimize():action==='maximize'?current.toggleMaximize():current.close();
      void operation.catch(console.error);
      return;
    }
    void window.talk.invoke(`window:${action}`).catch(console.error);
  };

  return <div className="window-bar" data-tauri-drag-region="" onDoubleClick={event => { if (!(event.target as HTMLElement).closest('button')) control('maximize'); }}>
    <div className="traffic-lights">
      <button className="traffic close" type="button" aria-label={t('closeWindow')} title={t('close')} onClick={() => control('close')} />
      <button className="traffic minimize" type="button" aria-label={t('minimizeWindow')} title={t('minimize')} onClick={() => control('minimize')} />
      <button className="traffic maximize" type="button" aria-label={t('maximizeWindow')} title={t('maximizeRestore')} onClick={() => control('maximize')} />
    </div>
    <span className="window-title">{title}</span>
  </div>;
}
