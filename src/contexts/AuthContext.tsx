import { createContext, useContext, useState, type ReactNode } from 'react';
import { clearNgaRuntimeCache } from '../services/ngaApi';

const AuthContext = createContext<{ revision: number; accountChanged: () => void } | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const accountChanged = () => {
    clearNgaRuntimeCache();
    try { sessionStorage.removeItem('nreader_search_state'); } catch { /* A cache failure must not undo a completed login. */ }
    setRevision(value => value + 1);
  };
  return <AuthContext.Provider value={{ revision, accountChanged }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
