import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { initEmailJS } from './lib/emailjs';
import { captureReferralFromURL } from './services/referrals';

function Main() {
  useEffect(() => {
    // Capture referral code from URL parameter ?ref=
    captureReferralFromURL();
    
    // Initialize EmailJS
    initEmailJS();

    // Initialize Preline after DOM is ready
    if (typeof window !== 'undefined' && document.readyState === 'complete') {
      import('preline').then(({ HSStaticMethods }) => {
        try {
          HSStaticMethods.autoInit();
        } catch (error) {
          console.warn('Preline initialization error:', error);
        }
      });
    } else if (typeof window !== 'undefined') {
      window.addEventListener('load', () => {
        import('preline').then(({ HSStaticMethods }) => {
          try {
            HSStaticMethods.autoInit();
          } catch (error) {
            console.warn('Preline initialization error:', error);
          }
        });
      });
    }
  }, []);

  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Main />
  </React.StrictMode>
);

