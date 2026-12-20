import { cookies } from 'next/headers';
import { verify, COOKIE } from '@/lib/session';
import { SERVICE_RECEIPT } from '@/lib/receipts';
import { TopBar, SideNav, Footer, Barrier, ReceiptDetails, Stamp } from '../../_components';

export const metadata = { title: 'Служебный архив · Рубеж' };
export const dynamic = 'force-dynamic';

export default async function Archive() {
  // Section authorization intentionally lives only in middleware (CVE-2025-29927).
  // Object authorization for the original is a separate check in original/kp-041.
  const session = await verify((await cookies()).get(COOKIE)?.value);
  const who = session?.sub || 'аноним';
  return <><TopBar user={who} /><div className="shell"><SideNav active="admin" /><main className="main"><div className="pagehead pagehead--gate"><Barrier raised /><div><h1>Служебный архив</h1><p className="muted">Перечень архивных записей. <Stamp tone="ok">раздел открыт</Stamp></p></div></div><div className="grid"><section className="block block--wide" aria-labelledby="record-h"><h2 id="record-h">КП-041 · квитанция</h2><ReceiptDetails receipt={SERVICE_RECEIPT} /><p><a href="/dashboard/admin/original/kp-041">Запросить оригинал</a></p></section><section className="block block--wide"><h2>Права чтения</h2><p className="muted">Видимость записи в архиве не означает разрешение на чтение оригинала. Такая проверка выполняется отдельно для объекта.</p></section></div></main></div><Footer /></>;
}
