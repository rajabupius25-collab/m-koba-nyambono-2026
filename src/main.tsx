import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {initGlobalErrorTracking} from './lib/errorTracking';
import './index.css';

initGlobalErrorTracking();

createRoot(document.getElementById('root')!).render(<App />);
