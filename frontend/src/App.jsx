import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './Home';
import Downloader from './Downloader';
import Converter from './Converter';
import './index.css';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/download" element={<Downloader />} />
        <Route path="/convert" element={<Converter />} />
      </Routes>
    </Router>
  );
}

export default App;
