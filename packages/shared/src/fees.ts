/**
 * Platform fee rules.
 *
 * All money is handled as integer paise (1 INR = 100 paise) so that no
 * floating point error can creep into what students pay or institutes receive.
 *
 * Rules:
 *  - The platform takes a commission (default 5%) on every course sale.
 *  - GST (default 18%) is charged on that commission.
 *  - Each institute chooses who bears commission + GST:
 *      DEDUCT_FROM_INSTITUTE: student pays the listed price, the institute's
 *                             payout is reduced by commission + GST.
 *      ADD_TO_STUDENT:        commission + GST is added on top of the price,
 *                             the institute receives the full price.
 *  - Each institute pays a monthly platform ("internet handling") fee,
 *    default ₹1,000 + 18% GST = ₹1,180.
 */

export type CommissionMode = "DEDUCT_FROM_INSTITUTE" | "ADD_TO_STUDENT";

export interface FeeRates {
  /** Commission in basis points: 500 = 5%. */
  commissionBps: number;
  /** GST in basis points: 1800 = 18%. */
  gstBps: number;
  /** Monthly platform fee before GST, in paise: 100000 = ₹1,000. */
  monthlyFeePaise: number;
}

export const DEFAULT_RATES: FeeRates = {
  commissionBps: 500,
  gstBps: 1800,
  monthlyFeePaise: 100_000,
};

export interface Coupon {
  type: "PERCENT" | "FLAT";
  /** Percent in basis points for PERCENT (1000 = 10%), paise for FLAT. */
  value: number;
}

export interface CheckoutBreakdown {
  listPricePaise: number;
  discountPaise: number;
  /** Price after discount: the amount commission is calculated on. */
  netPricePaise: number;
  commissionPaise: number;
  commissionGstPaise: number;
  /** Total the student is charged by the payment gateway. */
  studentPaysPaise: number;
  /** Amount transferred to the institute. */
  institutePayoutPaise: number;
  /** Amount retained by the platform (commission + GST on it). */
  platformRevenuePaise: number;
  commissionMode: CommissionMode;
}

/** Percentage of an integer paise amount, rounded half-up to the paisa. */
export function applyBps(amountPaise: number, bps: number): number {
  assertPaise(amountPaise, "amount");
  if (!Number.isInteger(bps) || bps < 0) throw new Error("bps must be a non-negative integer");
  // Integer arithmetic: (amount * bps + 5000) / 10000, floored, is half-up rounding.
  return Math.floor((amountPaise * bps + 5000) / 10000);
}

export function couponDiscount(listPricePaise: number, coupon?: Coupon | null): number {
  if (!coupon) return 0;
  const raw = coupon.type === "PERCENT" ? applyBps(listPricePaise, coupon.value) : coupon.value;
  return Math.max(0, Math.min(raw, listPricePaise));
}

export function computeCheckout(
  listPricePaise: number,
  mode: CommissionMode,
  rates: FeeRates = DEFAULT_RATES,
  coupon?: Coupon | null,
): CheckoutBreakdown {
  assertPaise(listPricePaise, "listPrice");
  const discountPaise = couponDiscount(listPricePaise, coupon);
  const netPricePaise = listPricePaise - discountPaise;
  const commissionPaise = applyBps(netPricePaise, rates.commissionBps);
  const commissionGstPaise = applyBps(commissionPaise, rates.gstBps);
  const platformRevenuePaise = commissionPaise + commissionGstPaise;

  const studentPaysPaise =
    mode === "ADD_TO_STUDENT" ? netPricePaise + platformRevenuePaise : netPricePaise;
  const institutePayoutPaise =
    mode === "ADD_TO_STUDENT" ? netPricePaise : netPricePaise - platformRevenuePaise;

  return {
    listPricePaise,
    discountPaise,
    netPricePaise,
    commissionPaise,
    commissionGstPaise,
    studentPaysPaise,
    institutePayoutPaise,
    platformRevenuePaise,
    commissionMode: mode,
  };
}

export interface SubscriptionBreakdown {
  feePaise: number;
  gstPaise: number;
  totalPaise: number;
}

export function computeMonthlyFee(rates: FeeRates = DEFAULT_RATES): SubscriptionBreakdown {
  const gstPaise = applyBps(rates.monthlyFeePaise, rates.gstBps);
  return { feePaise: rates.monthlyFeePaise, gstPaise, totalPaise: rates.monthlyFeePaise + gstPaise };
}

/** Format paise as Indian rupees, e.g. 1234567 -> "₹12,345.67". */
export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/** Parse a rupee amount typed by a user ("1,499.50") into paise. */
export function rupeesToPaise(input: string | number): number {
  const s = String(input).replace(/[,₹\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Invalid amount: ${input}`);
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

function assertPaise(v: number, name: string) {
  if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${name} must be a non-negative integer number of paise`);
}
