import { WorkToolKey } from './types';

interface LogWorkParams {
  tool: WorkToolKey;
  actionLabel: string;
  count?: number;
}

/**
 * Lightweight work logger hook stub kept for compatibility.
 * Actual customer work logs are written purely client-side via AuthContext.trackWork().
 */
export async function logCustomerWork(_params: LogWorkParams): Promise<void> {
  // No custom backend route required.
}
