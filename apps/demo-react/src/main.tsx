import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
import '@kanoza/demo-shared/brand.scss';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';

createRoot(document.getElementById('root')!).render(<App />);
