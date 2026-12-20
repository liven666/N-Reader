import { Outlet, useLocation } from 'react-router-dom';
import BottomNav from './BottomNav';
import { useAuth } from '../../contexts/AuthContext';

export default function MobileLayout() {
  const { revision } = useAuth();
  const { pathname } = useLocation();
  const reading = pathname.startsWith('/thread/');
  return (
    <div className="reader-shell mx-auto flex h-full min-w-0 flex-col overflow-hidden bg-[#fffdf6] text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
      <main key={revision} className="safe-top relative min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </main>
      {!reading && <BottomNav />}
    </div>
  );
}
