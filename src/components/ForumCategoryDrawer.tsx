import { useI18n } from '../i18n';
import { useId, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface Props {
  key?: string;
  name: string;
  count: number;
  expanded: boolean;
  nested?: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export default function ForumCategoryDrawer({ name, count, expanded, nested = false, onToggle, children }: Props) {
  const { t } = useI18n();
  const panelId = useId();
  const Heading = nested ? 'h3' : 'h2';
  return <section className={nested ? 'border-t border-gray-200/70 dark:border-zinc-800' : 'border-b border-gray-200 dark:border-zinc-800'}>
    <Heading>
      <button type="button" title={t(expanded ? '收起{0}' : '展开{0}', name)} aria-label={t(expanded ? '收起{0}' : '展开{0}', name)} aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}
        className={`flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-amber-100/40 dark:hover:bg-zinc-800 ${nested ? 'text-sm' : 'text-base'} font-medium`}>
        {expanded ? <ChevronDown size={18} className="shrink-0 text-gray-500" /> : <ChevronRight size={18} className="shrink-0 text-gray-500" />}
        <span className="min-w-0 flex-1 break-words leading-snug">{name}</span>
        <span className="shrink-0 text-xs font-normal tabular-nums text-gray-500 dark:text-gray-400">{count}</span>
      </button>
    </Heading>
    <div id={panelId} role="region" aria-label={t('{0}专区列表', name)} hidden={!expanded} className={nested ? '' : 'ml-4 border-l-2 border-amber-200 dark:border-zinc-700'}>
      {expanded && children}
    </div>
  </section>;
}
