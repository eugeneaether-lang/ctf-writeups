import { Brand, Footer, Barrier } from './_components';

export const metadata = { title: 'Не найдено · Рубеж' };

export default function NotFound() {
  return (
    <>
      <header className="topbar">
        <Brand />
        <span className="topbar__zone">Внутренний контур</span>
      </header>
      <main className="state">
        <Barrier />
        <p className="state__code num">404</p>
        <h1>Такого раздела нет</h1>
        <p className="muted">Проверьте адрес или вернитесь на обзор — все разделы портала собраны в левом меню.</p>
        <a className="btn" href="/dashboard">На обзор</a>
      </main>
      <Footer />
    </>
  );
}
