import { describe, it, expect } from 'vitest';
import { canUnlockPhase } from './permissions';
import { INSTALLATION_TYPES } from './types/installations-programming/types-seven-phases';
import { validatePhaseCompletion } from './types/installations-programming/validation-seven-phases';
import type { InstallationSevenPhasesData } from './types/installations-programming/types-seven-phases';
import { SOFTWARE_OPTIONS } from './types/licenses/types';

describe('installations and licenses additions', () => {
  it('lets Admin and User unlock phases, denies missing userType', () => {
    expect(canUnlockPhase('Admin')).toBe(true);
    expect(canUnlockPhase('User')).toBe(true);
    expect(canUnlockPhase(null)).toBe(false);
  });

  it('includes the Relógio de Ponto installation type', () => {
    expect(INSTALLATION_TYPES).toContain('Relógio de Ponto');
  });

  it('includes the Cloud Relogio de Ponto software option', () => {
    expect(SOFTWARE_OPTIONS.some((o) => o.value === 'Cloud Relogio de Ponto')).toBe(true);
  });

  it('does not complete phase 7 without a photo', () => {
    const data = { phase7: { dumpLido: true, copiaSeguranca: true, fotosInstalacao: [] } } as unknown as InstallationSevenPhasesData;
    expect(validatePhaseCompletion(7, data)).toBe(false);
  });
});
