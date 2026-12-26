import { describe, it, expect } from 'vitest';
import { ROUTE_CONFIGS } from '../../src/app/routeAccess';

describe('Finances Consolidation & Single Financial Place', () => {
  it('registers finances route with admin authorization', () => {
    const financesRoute = ROUTE_CONFIGS.finances;
    expect(financesRoute).toBeDefined();
    expect(financesRoute.id).toBe('finances');
    expect(financesRoute.title).toBe('Finances');
    expect(financesRoute.requiresAdmin).toBe(true);
    expect(financesRoute.subtitle).toContain('tuition');
  });

  it('preserves legacy route configurations for fees and reports as aliases', () => {
    expect(ROUTE_CONFIGS.fees).toBeDefined();
    expect(ROUTE_CONFIGS.fees.requiresAdmin).toBe(true);
    expect(ROUTE_CONFIGS.reports).toBeDefined();
    expect(ROUTE_CONFIGS.reports.requiresAdmin).toBe(true);
  });
});
