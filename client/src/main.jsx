import { leaving } from './lib/arrive.js'; // en premier : récupère les affaires de l'ancienne adresse
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './lib/install.js'; // écoute « installer l'appli » dès le chargement
import '@fontsource-variable/inter';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import './styles/index.css';

if (!leaving) ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
