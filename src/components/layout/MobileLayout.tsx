import { Outlet } from "react-router-dom";
import BottomNav from "./BottomNav";
import { useAuth } from '../../contexts/AuthContext';

export default function MobileLayout() {
  const { revision } = useAuth();
  return (
    <div className="flex flex-col h-full bg-[#FDF4D4] dark:bg-zinc-950 text-[#333333] dark:text-gray-100 overflow-hidden font-sans">
      <main key={revision} className="flex-1 min-h-0 overflow-hidden pb-16 w-full max-w-md mx-auto relative shadow-xl bg-[#FFFCEF] dark:bg-zinc-900 safe-top">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
