import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {NotificationProvider} from './utils/notifications.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  registerSW({immediate: true});
}

if (typeof document !== 'undefined') {
  const preventPinchGesture = (event: Event) => {
    event.preventDefault();
  };
  const preventMultiTouch = (event: TouchEvent) => {
    if (event.touches.length > 1) {
      event.preventDefault();
    }
  };

  document.addEventListener('gesturestart', preventPinchGesture, {passive: false});
  document.addEventListener('gesturechange', preventPinchGesture, {passive: false});
  document.addEventListener('gestureend', preventPinchGesture, {passive: false});
  document.addEventListener('touchstart', preventMultiTouch, {passive: false});
  document.addEventListener('touchmove', preventMultiTouch, {passive: false});
}

createRoot(document.getElementById('root')!).render(
  <NotificationProvider>
    <App />
  </NotificationProvider>
);
