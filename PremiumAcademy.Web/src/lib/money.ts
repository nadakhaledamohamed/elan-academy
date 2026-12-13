// US-dollar amounts read the same in both languages: $17, never 17 US$.
export const money = (value: number) => {
  const n = Math.round(value * 100) / 100;
  const cents = Math.abs(n % 1) > 0.001 ? 2 : 0;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents, maximumFractionDigits: cents }).format(n);
};
