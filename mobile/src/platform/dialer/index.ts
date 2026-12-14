export function dialTarget(phone: string) {
  if (!/^[+0-9 -]{3,20}$/.test(phone)) return;
  const digits = phone.replace(/[ -]/g, '');
  if (/^\+?\d{3,20}$/.test(digits)) return 'tel:' + digits;
}
