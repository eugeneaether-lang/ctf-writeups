import { cookies } from 'next/headers';
import { verify, COOKIE } from '@/lib/session';
import { TopBar, SideNav, Footer, ReceiptDetails, Stamp } from '../_components';
import { SERVICE_RECEIPT, ownReceipt } from '@/lib/receipts';

export const metadata = { title: 'Обзор · Рубеж' };

const TASKS = [
  { id: 'РБ-2318', title: 'Согласовать доступ к VPN для подрядчика «ТехСервис»', due: 'сегодня', state: 'открыта' },
  { id: 'РБ-2311', title: 'Перевыпустить пропуска отдела закупок', due: 'пт', state: 'на проверке' },
  { id: 'РБ-2297', title: 'Обновить инструкцию по удалённой работе', due: 'пн', state: 'открыта' },
  { id: 'РБ-2290', title: 'Списать ноутбуки из кабинета 412', due: 'пн', state: 'на проверке' },
];
const NEWS = [
  { d: '16.10', title: 'Плановое окно обслуживания', text: 'В субботу с 02:00 до 04:00 портал и почта будут недоступны.' },
  { d: '14.10', title: 'Портал обновлён до версии 1.4', text: 'Новый раздел «Дежурные» и быстрый поиск сотрудников. Список изменений — во внутренней вики.' },
  { d: '09.10', title: 'Пропуска нового образца', text: 'Старые пропуска действуют до 1 декабря. Замена — в бюро пропусков, корп. А, каб. 104.' },
];
const DUTY = [
  { role: 'Администратор периметра', name: 'А. Пятроўская', tel: 'вн. 3-12' },
  { role: 'Служба поддержки', name: 'Д. Мельник', tel: 'вн. 3-00' },
  { role: 'Бюро пропусков', name: 'О. Гринь', tel: 'вн. 1-04' },
];

export default async function Dashboard({ searchParams }) {
  const sp = (await searchParams) || {};
  const denied = sp.denied === '1';
  const store = await cookies();
  const session = await verify(store.get(COOKIE)?.value);
  const name = session?.sub || 'сотрудник';

  return (
    <>
      <TopBar user={name} />
      <div className="shell">
        <SideNav active="overview" />
        <main className="main">
          <div className="pagehead">
            <h1>Обзор</h1>
            <p className="muted">Добрый день, {name}. Четыре задачи ждут вас на этой неделе.</p>
          </div>

          {denied ? (
            <div className="notice" role="status">
              <Stamp tone="deny">отказано</Stamp>
              <p>Раздел «Админ-консоль» доступен только администраторам периметра. Ваша роль — «сотрудник».</p>
            </div>
          ) : null}

          <div className="grid">
            <section className="block" aria-labelledby="receipt-h">
              <h2 id="receipt-h">Вложение к РБ-2319</h2>
              <p>Сотрудник приложил к обращению копию квитанции из утреннего письма.</p>
              <ReceiptDetails receipt={SERVICE_RECEIPT} />
              <p className="muted">Копия доступна сотруднику. Оригинал хранится в служебном архиве.</p>
            </section>

            <section className="block" aria-labelledby="own-receipt-h">
              <h2 id="own-receipt-h">Моя квитанция</h2>
              <ReceiptDetails receipt={ownReceipt(name)} />
              <p><a href="/dashboard/receipts/own/original">Открыть оригинал</a></p>
            </section>

            <section className="block" aria-labelledby="me-h">
              <h2 id="me-h">Учётная запись</h2>
              <dl className="kv">
                <div><dt>Логин</dt><dd>{name}</dd></div>
                <div><dt>Роль</dt><dd>{session?.role === 'admin' ? 'администратор' : 'сотрудник'} <span className="muted">({session?.role || 'user'})</span></dd></div>
                <div><dt>Контур</dt><dd>внутренний</dd></div>
                <div><dt>Сессия</dt><dd>активна, 2 часа</dd></div>
              </dl>
            </section>

            <section className="block block--wide" id="tasks" aria-labelledby="tasks-h">
              <h2 id="tasks-h">Мои задачи</h2>
              <table className="table">
                <thead><tr><th scope="col">Номер</th><th scope="col">Задача</th><th scope="col">Срок</th><th scope="col">Статус</th></tr></thead>
                <tbody>
                  {TASKS.map((t) => (
                    <tr key={t.id}>
                      <td className="num muted">{t.id}</td>
                      <td>{t.title}</td>
                      <td className="muted">{t.due}</td>
                      <td><span className={t.state === 'открыта' ? 'tstate tstate--open' : 'tstate tstate--review'}>{t.state}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="block" id="news" aria-labelledby="news-h">
              <h2 id="news-h">Объявления</h2>
              <ul className="news">
                {NEWS.map((n) => (
                  <li key={n.d}>
                    <span className="num muted">{n.d}</span>
                    <div><b>{n.title}</b><p className="muted">{n.text}</p></div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="block" id="duty" aria-labelledby="duty-h">
              <h2 id="duty-h">Дежурные сегодня</h2>
              <ul className="duty">
                {DUTY.map((p) => (
                  <li key={p.role}><span className="muted">{p.role}</span><b>{p.name}</b><span className="num">{p.tel}</span></li>
                ))}
              </ul>
            </section>
          </div>
        </main>
      </div>
      <Footer />
    </>
  );
}
