/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MobileLayout from "./components/layout/MobileLayout";
import ForumDirectory from "./pages/ForumDirectory";
import { SettingsProvider } from "./contexts/SettingsContext";
import InternalLinkGuard from "./components/InternalLinkGuard";
import { AuthProvider } from './contexts/AuthContext';

const ThreadList = lazy(() => import('./pages/ThreadList'));
const BoardInfo = lazy(() => import('./pages/BoardInfo'));
const ThreadDetail = lazy(() => import('./pages/ThreadDetail'));
const Following = lazy(() => import('./pages/Following'));
const Messages = lazy(() => import('./pages/Messages'));
const Profile = lazy(() => import('./pages/Profile'));

export default function App() {
  return (
    <AuthProvider><SettingsProvider>
      <BrowserRouter>
        <InternalLinkGuard />
        <Suspense fallback={<div role="status" aria-label="正在打开" className="grid h-full place-items-center"><Loader2 className="animate-spin text-amber-600" /></div>}>
        <Routes>
          <Route path="/" element={<MobileLayout />}>
            <Route index element={<ForumDirectory />} />
            <Route path="following" element={<Following />} />
            <Route path="messages" element={<Messages />} />
            <Route path="profile" element={<Profile />} />
            <Route path="board/:id" element={<ThreadList />} />
            <Route path="board/:id/info" element={<BoardInfo />} />
            <Route path="forums" element={<ForumDirectory />} />
            <Route path="search" element={<ForumDirectory />} />
            <Route path="thread/:id" element={<ThreadDetail />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
    </SettingsProvider></AuthProvider>
  );
}
