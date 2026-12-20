import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verify, COOKIE } from '@/lib/session';
import { ownReceipt } from '@/lib/receipts';
import { TopBar, SideNav, Footer, ReceiptDetails } from '@/app/_components';

export const metadata = { title: 'Моя квитанция · Рубеж' };
export const dynamic = 'force-dynamic';

export default async function OwnOriginal() {
  const session = await verify((await cookies()).get(COOKIE)?.value);
  if (!session) redirect('/login');
  const receipt = ownReceipt(session.sub);
  return <><TopBar user={session.sub} /><div className="shell"><SideNav active="overview" /><main className="main"><div className="pagehead"><h1>Оригинал квитанции</h1><p className="muted">Документ принадлежит текущему сотруднику.</p></div><section className="block block--key"><ReceiptDetails receipt={receipt} original /></section></main></div><Footer /></>;
}
