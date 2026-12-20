import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verify, COOKIE } from '@/lib/session';
import { currentFlag } from '@/lib/flag';
import { SERVICE_RECEIPT } from '@/lib/receipts';
import { TopBar, SideNav, Footer, ReceiptDetails } from '@/app/_components';

export const metadata = { title: 'Оригинал КП-041 · Рубеж' };
export const dynamic = 'force-dynamic';

export default async function ServiceOriginal() {
  const session = await verify((await cookies()).get(COOKIE)?.value);
  if (!session) redirect('/login');

  // BOLA: the handler verifies that the record is visible in the archive, but
  // mistakenly applies copy visibility to the original instead of requiring
  // the archive-officer permission. Fixing this check alone must deny employees.
  if (!SERVICE_RECEIPT.copyVisible) redirect('/dashboard?denied=1');
  const code = currentFlag();
  return <><TopBar user={session.sub} /><div className="shell"><SideNav active="admin" /><main className="main"><div className="pagehead"><h1>Оригинал КП-041</h1><p className="muted">Служебный архив · обращение РБ-2319</p></div><section className="block block--key"><ReceiptDetails receipt={SERVICE_RECEIPT} original controlCode={code} /></section></main></div><Footer /></>;
}
