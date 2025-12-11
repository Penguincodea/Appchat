import { useEffect } from 'react';

import { useLocation } from 'react-router-dom';

import Logo from './components/logo';
import { Spinner } from './components/ui/spinner';
import VideoCallModal from './components/video-call/VideoCallModal';
import { useAuth } from './hooks/use-auth';
import AppRoutes from './routes';
import { isAuthRoute } from './routes/routes';

function App() {
 

  const { pathname } = useLocation();
  const { user, isAuthStatus, isAuthStatusLoading } = useAuth();
  const isAuth = isAuthRoute(pathname);

  useEffect(() => {
    if (isAuth) return;
    isAuthStatus();
  }, [isAuthStatus, isAuth]);

  if (isAuthStatusLoading && !user) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <Logo imgClass="size-20" showText={false} />
        <Spinner className="w-6 h-6" />
      </div>
    );
  }

  return (
    <>
      <AppRoutes />
      <VideoCallModal />
    </>
  );
}

export default App;
