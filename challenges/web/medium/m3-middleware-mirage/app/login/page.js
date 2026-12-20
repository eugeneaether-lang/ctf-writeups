import { Brand, Stamp, Footer } from '../_components';

export const metadata = { title: 'Вход · Рубеж' };

// Today's checkpoint log shown beside the form (static, cosmetic).
const LOG = [
  { t: '10:02', what: 'Вход в портал', who: 'i.savenko', ok: true },
  { t: '10:02', what: 'Вход в портал', who: 'm.hraboŭski', ok: true },
  { t: '10:03', what: 'Открытие админ-консоли', who: 'роль: сотрудник', ok: false },
  { t: '10:03', what: 'Вход в портал', who: 'a.piatrouskaya', ok: true },
  { t: '10:04', what: 'Открытие админ-консоли', who: 'роль: сотрудник', ok: false },
  { t: '10:04', what: 'Вход в портал', who: 'd.melnik', ok: true },
  { t: '10:05', what: 'Открытие админ-консоли', who: 'роль: сотрудник', ok: false },
];

export default async function Login({ searchParams }) {
  const sp = (await searchParams) || {};
  const next = typeof sp.next === 'string' && sp.next.startsWith('/') ? sp.next : '/dashboard';
  const error = sp.error === '1';

  return (
    <>
      <header className="topbar">
        <Brand href="/login" />
        <span className="topbar__zone">Внутренний контур</span>
      </header>
      <main className="signin">
        <section className="checkpoint" aria-labelledby="case-h">
          <h1 id="case-h">Обращение РБ-2319</h1>
          <p>«Вчера бюро пропусков закрыло мне доступ в админ-консоль. Сегодня утром оттуда пришла квитанция. Письмо задержалось или я всё ещё могу открыть раздел?»</p>
          <dl className="kv">
            <div><dt>Доступ отозван</dt><dd><time dateTime="2026-11-24T17:40:00+03:00">24 ноября, 17:40</time></dd></div>
            <div><dt>Письмо доставлено</dt><dd><time dateTime="2026-11-25T09:12:00+03:00">25 ноября, 09:12</time></dd></div>
          </dl>
          <p>Время проходной · Минск (UTC+3).</p>
          <details>
            <summary>Журнал проходной за 25 ноября с 10:00</summary>
            <table className="log">
              <thead>
                <tr><th scope="col">Время</th><th scope="col">Событие</th><th scope="col">Кто</th><th scope="col">Итог</th></tr>
              </thead>
              <tbody>
                {LOG.map((r, i) => (
                  <tr key={i}>
                    <td className="num">{r.t}</td>
                    <td>{r.what}<span className="log__who-m">{r.who}</span></td>
                    <td className="muted">{r.who}</td>
                    <td>{r.ok ? <Stamp tone="ok">допущен</Stamp> : <Stamp tone="deny">отказано</Stamp>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        <section className="signin__form" aria-labelledby="signin-h">
          <h2 id="signin-h">Демовход сотрудника</h2>
          <p className="lede" id="login-info">Для входа подойдут любой логин латиницей (2–32 символа) и пароль от 4 символов.</p>

          {error ? <div className="alert" role="alert">Логин должен содержать от 2 до 32 символов. Подойдут латинские буквы, цифры, точка, дефис и подчёркивание. Минимальная длина пароля — 4 символа.</div> : null}

          <form method="post" action="/api/session" aria-describedby="login-info" autoComplete="off" className="form">
            <input type="hidden" name="next" value={next} />
            <div className="field">
              <label htmlFor="l">Логин</label>
              <input id="l" name="login" placeholder="i.savenko" required maxLength={32} autoCapitalize="none" spellCheck={false} />
            </div>
            <div className="field">
              <label htmlFor="p">Пароль</label>
              <input id="p" name="password" type="password" required maxLength={128} />
            </div>
            <button className="btn" type="submit">Войти</button>
          </form>
        </section>
      </main>
      <Footer />
    </>
  );
}
