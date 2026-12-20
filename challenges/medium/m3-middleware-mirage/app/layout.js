import './globals.css';

export const metadata = {
  title: 'Рубеж — внутренний портал',
  description: 'Единый внутренний портал компании: сотрудники, задачи, служебные разделы.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
