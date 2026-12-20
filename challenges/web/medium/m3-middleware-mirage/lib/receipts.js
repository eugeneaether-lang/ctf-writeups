export const SERVICE_RECEIPT = {
  id: 'kp-041', number: 'КП-041', created: '25 ноября, 09:08', employee: 'i.savenko', copyVisible: true,
};

export function ownReceipt(login) {
  return {
    id: 'own', number: 'КП-102', created: '12 декабря, 10:20', employee: login,
    amount: '48,00 BYN', purpose: 'Взнос за содержание помещения', copyVisible: true,
  };
}
