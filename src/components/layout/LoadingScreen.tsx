import React from 'react';
import { AnimatedLogo } from './AnimatedLogo';

export const LoadingScreen: React.FC = () => {
  return (
    <div 
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/5 dark:bg-black/10 transition-opacity duration-300"
      style={{ backdropFilter: 'blur(2px)' }}
    >
      <AnimatedLogo size={96} />
    </div>
  );
};

























