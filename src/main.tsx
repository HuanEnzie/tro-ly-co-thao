import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './phong.css';
import App from './App';
import './ui/app.css';

// trang tuần cần lịch năm học ngay: gọi cả hai gói cùng lúc, khỏi chờ gói này xong mới tới gói kia
void import('./agent/engines/soan-chu-de').catch(() => undefined);
void import('./data/khgd-nam.json').catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
