import { apiRequest, getAuthToken } from './api';
import { WorkToolKey } from './types';

interface LogWorkParams {
  tool: WorkToolKey;
  actionLabel: string;
  count?: number;
}

/**
 * Records a lightweight work count entry via the server API.
 * ZERO PDFs, photos, or personal document content ever leave the browser.
 */
export async function logCustomerWork({
  tool,
  actionLabel,
  count = 1,
}: LogWorkParams): Promise<void> {
  if (!getAuthToken()) return;
  try {
    await apiRequest('/api/work/log', {
      method: 'POST',
      body: JSON.stringify({
        tool,
        actionLabel: actionLabel.trim().slice(0, 80) || tool,
        count: Math.max(1, Math.min(100, Math.round(count))),
      }),
    });
  } catch (err) {
    console.warn('Work log skipped:', err instanceof Error ? err.message : err);
  }
}
