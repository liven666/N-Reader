import { useI18n } from '../i18n';
import { useState } from 'react';
import { Check } from 'lucide-react';
import type { Board } from '../services/ngaApi';
import ReaderSheet from './ReaderSheet';

interface HotBoardEditModalProps {
  board: Board;
  onSave: (board: Board) => void;
  onClose: () => void;
}

export function HotBoardEditModal({ board, onSave, onClose }: HotBoardEditModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || '');
  const [icon, setIcon] = useState(board.icon || '');

  return <ReaderSheet title={t('编辑热门板块')} close={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      if (name.trim()) onSave({ ...board, name: name.trim(), description: description.trim(), icon: icon.trim(), custom: true });
    }} className="space-y-4 p-4">
      <div className="flex justify-between text-sm text-zinc-500 dark:text-zinc-400">{t('板块 ID')}<span>{board.id}</span></div>
      <label className="reader-input">{t('名称')}
        <input type="text" value={name} onChange={event => setName(event.target.value)} required />
      </label>
      <label className="reader-input">{t('描述')}
        <input type="text" value={description} onChange={event => setDescription(event.target.value)} placeholder={t('可选')} />
      </label>
      <label className="reader-input">{t('备用图标')}
        <input type="text" value={icon} onChange={event => setIcon(event.target.value)} placeholder={t('可选')} />
      </label>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} className="reader-action">{t('取消')}</button>
        <button type="submit" disabled={!name.trim()} className="flex min-h-11 items-center gap-2 rounded-md bg-amber-700 px-4 text-sm text-white disabled:opacity-40">
          <Check size={16} />{t('保存')}
        </button>
      </div>
    </form>
  </ReaderSheet>;
}
