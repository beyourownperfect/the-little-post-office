import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { attachFoleyUnlock } from '../domain/foley';
import { AuthProvider } from '../features/auth/AuthContext';
import { AppRouter } from './router';

export function App() {
  useEffect(() => {
    attachFoleyUnlock();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </MotionConfig>
  );
}
