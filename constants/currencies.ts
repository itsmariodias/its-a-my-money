export interface Currency {
  code: string;
  name: string;
  symbol: string;
}

export const CURRENCIES: Currency[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr' },
  { code: 'PLN', name: 'Polish Złoty', symbol: 'zł' },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč' },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft' },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei' },
  { code: 'BGN', name: 'Bulgarian Lev', symbol: 'лв' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'RUB', name: 'Russian Ruble', symbol: '₽' },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'ILS', name: 'Israeli Shekel', symbol: '₪' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫' },
  { code: 'ARS', name: 'Argentine Peso', symbol: '$' },
  { code: 'CLP', name: 'Chilean Peso', symbol: '$' },
  { code: 'COP', name: 'Colombian Peso', symbol: '$' },
  { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵' },
];

export interface NumberFormatOption {
  id: string;
  label: string;
  description: string;
}

export const NUMBER_FORMATS: NumberFormatOption[] = [
  { id: 'en-US', label: '1,234.56', description: 'US / UK' },
  { id: 'de-DE', label: '1.234,56', description: 'European' },
  { id: 'fr-FR', label: '1\u202F234,56', description: 'French' },
  { id: 'en-IN', label: '1,23,456.78', description: 'Indian' },
  { id: 'plain', label: '1234.56', description: 'No grouping' },
];

export function getCurrencyByCode(code: string): Currency {
  return CURRENCIES.find((c) => c.code === code) ?? { code, name: code, symbol: code };
}

export function getCurrencySymbol(code: string): string {
  return getCurrencyByCode(code).symbol;
}

export function formatAmount(
  amount: number,
  currencyCode: string,
  type?: 'income' | 'expense',
  locale: string = 'en-US',
): string {
  let str: string;
  try {
    const opts: Intl.NumberFormatOptions = {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    };
    str = new Intl.NumberFormat(locale === 'plain' ? 'en-US' : locale, {
      ...opts,
      ...(locale === 'plain' ? { useGrouping: false } : {}),
    }).format(Math.abs(amount));
  } catch {
    const sym = getCurrencySymbol(currencyCode);
    str = `${sym}${Math.abs(amount).toFixed(2)}`;
  }
  if (type === 'income') return `+${str}`;
  if (type === 'expense') return `-${str}`;
  return (amount < 0 ? '-' : '') + str;
}

/**
 * Reads a typed amount, taking a comma as the decimal separator as well as a point.
 *
 * Args:
 *   text: The amount as typed, such as "12.50" or "12,50".
 *
 * Returns:
 *   The number, 0 for blank text, or NaN for anything else. Thousands separators give NaN,
 *   so "1,234.50" is refused instead of being cut short.
 */
export function parseAmount(text: string): number {
  return Number(text.replace(',', '.'));
}

/** Short axis label for an amount: 950 → "950", 1200 → "1.2k", 2500000 → "2.5M". No symbol. */
export function formatCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const short = (n: number, unit: string) => `${sign}${n.toFixed(1).replace(/\.0$/, '')}${unit}`;
  if (abs >= 1_000_000) return short(abs / 1_000_000, 'M');
  if (abs >= 1_000) return short(abs / 1_000, 'k');
  return `${sign}${Math.round(abs)}`;
}
