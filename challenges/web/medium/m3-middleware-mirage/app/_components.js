export function Brand({ href = '/dashboard' }) {
  return <a className="brand" href={href}><svg className="brand__mark" viewBox="0 0 28 28" aria-hidden="true"><rect x="3" y="18" width="4" height="7" /><rect x="6" y="12.5" width="20" height="4.5" className="brand__arm" /></svg><span className="brand__name">Рубеж</span></a>;
}
export function Footer() {
  return <footer className="foot"><span>© 2026 Рубеж — внутренний портал компании</span><span>Версия 1.5</span><span>ИТ-департамент · вн. 3-00</span></footer>;
}
export function TopBar({ user }) {
  return <header className="topbar"><Brand /><span className="topbar__zone">Внутренний контур</span><div className="topbar__user"><span className="topbar__login">{user}</span><a className="topbar__out" href="/api/logout">Выйти</a></div></header>;
}
export function Barrier({ raised = false }) {
  return <span className={raised ? 'barrier is-raised' : 'barrier'} aria-hidden="true"><span className="barrier__arm" /></span>;
}
export function Stamp({ tone = 'deny', children }) {
  return <span className={`stamp stamp--${tone}`}>{children}</span>;
}
export function ReceiptDetails({ receipt, original = false, controlCode = null }) {
  return <><dl className="kv"><div><dt>Номер</dt><dd>{receipt.number}</dd></div><div><dt>Сформирована</dt><dd>{receipt.created}</dd></div><div><dt>Сотрудник</dt><dd>{receipt.employee}</dd></div><div><dt>Представление</dt><dd>{original ? 'оригинал' : 'копия из письма'}</dd></div>{receipt.amount ? <><div><dt>Сумма</dt><dd>{receipt.amount}</dd></div><div><dt>Назначение</dt><dd>{receipt.purpose}</dd></div></> : null}</dl>{controlCode ? <><p>Контрольный код оригинала</p><div className="flag">{controlCode}</div></> : null}</>;
}
export function SideNav({ active }) {
  return <nav className="sidenav" aria-label="Разделы портала"><a href="/dashboard" className={active === 'overview' ? 'is-active' : ''}>Обзор</a><a href="/dashboard#tasks">Задачи</a><a href="/dashboard#news">Объявления</a><a href="/dashboard#duty">Дежурные</a><p className="sidenav__group">Служебное</p><a href="/dashboard/admin" className={`sidenav__restricted${active === 'admin' ? ' is-active' : ''}`}><span>Служебный архив</span><Barrier raised={active === 'admin'} /></a></nav>;
}
