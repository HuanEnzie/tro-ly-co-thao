import { lazy, Suspense } from 'react';
import { CapNhat, ChanLoi } from './cap-nhat';
import { ChatProvider } from './ui/chat';
import { LichProvider } from './ui/lich';
import Shell from './ui/Shell';
import CongCu from './ui/pages/CongCu';
import TroLy from './ui/pages/TroLy';
import { go, useRoute } from './ui/router';
import { SessionProvider } from './ui/session';

const Review = lazy(() => import('./ui/pages/Review'));
const Soan = lazy(() => import('./ui/pages/Soan'));
const Slides = lazy(() => import('./ui/pages/SlidesPage'));
const DanhGia = lazy(() => import('./ui/pages/DanhGia'));
const Kho = lazy(() => import('./ui/pages/KhoPage'));
const ProgramPage = lazy(() => import('./ui/pages/ProgramPage'));

function Routes() {
  const route = useRoute();
  return (
    <Shell route={route}>
      <ChanLoi key={route}><Suspense fallback={<p className="note trang">Đang mở…</p>}>
        {route === 'tro-ly' && <TroLy />}
        {route === 'thu-vien' && <Kho />}
        {route === 'cong-cu' && <CongCu />}
        {route === 'soat' && <Review />}
        {route === 'soan' && <Soan />}
        {route === 'slide' && <Slides />}
        {route === 'danh-gia' && <DanhGia />}
        {route === 'chuong-trinh' && <ProgramPage />}
      </Suspense></ChanLoi>
    </Shell>
  );
}

export default function App() {
  // nạp file để soát xong thì chuyển sang trang Soát giáo án
  return (
    <SessionProvider onFilesAdded={() => go('soat')}>
      <LichProvider><ChatProvider><CapNhat /><ChanLoi><Routes /></ChanLoi></ChatProvider></LichProvider>
    </SessionProvider>
  );
}
