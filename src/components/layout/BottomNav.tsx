import { useI18n } from '../../i18n';
import { Home, Bookmark, Bell, User } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';

const navItems = [
  { icon: Home, label: '板块', path: '/' },
  { icon: Bookmark, label: '关注', path: '/following' },
  { icon: Bell, label: '消息', path: '/messages' },
  { icon: User, label: '我的', path: '/profile' },
] as const;

export default function BottomNav() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  return (
    <nav aria-label={t('主导航')} className="pb-safe flex shrink-0 border-t border-stone-200 bg-[#fffdf6] dark:border-zinc-800 dark:bg-zinc-900">
      {navItems.map(({ icon: Icon, label, path }) => {
        const selected = path === '/' ? !navItems.slice(1).some(item => item.path === pathname) : path === pathname;
        return <NavLink key={path} to={path} replace={pathname === path}
          className={`flex h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${selected
            ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-500 hover:text-amber-700 dark:text-zinc-400'}`}>
          <Icon size={22} strokeWidth={selected ? 2.3 : 1.8} className={selected ? 'fill-amber-100 dark:fill-amber-950' : ''} />
          {t(label)}
        </NavLink>;
      })}
    </nav>
  );
}
