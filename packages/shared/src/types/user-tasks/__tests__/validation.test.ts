import { describe, it, expect } from 'vitest';
import { getUserTaskState, validateUserTaskCreation, validateUserTaskUpdate } from '../validation';

const NOW = new Date('2026-11-29T12:00');
const CLIENT_ID = '11111111-1111-4111-8111-111111111111';

describe('getUserTaskState', () => {
  it('is Atrasado when not completed and planned date is before now', () => {
    expect(
      getUserTaskState({ estado: 'Em progresso', dataPrevistaExecucao: '2026-11-28T10:00' }, NOW)
    ).toBe('Atrasado');
  });

  it('stays Em progresso when planned date is in the future', () => {
    expect(
      getUserTaskState({ estado: 'Em progresso', dataPrevistaExecucao: '2026-11-30T10:00' }, NOW)
    ).toBe('Em progresso');
  });

  it('stays Concluída even when the planned date has passed', () => {
    expect(
      getUserTaskState({ estado: 'Concluída', dataPrevistaExecucao: '2026-11-01T10:00' }, NOW)
    ).toBe('Concluída');
  });
});

describe('validateUserTaskCreation / validateUserTaskUpdate', () => {
  const valid = {
    titulo: 'Tarefa',
    clientId: CLIENT_ID,
    dataPedido: '2026-11-01T09:00',
    dataPrevistaExecucao: '2026-11-10T10:00',
    estado: 'Em progresso' as const,
  };

  it('accepts valid data', () => {
    expect(validateUserTaskCreation(valid)).toEqual([]);
  });

  it('requires title, client and both dates on creation', () => {
    expect(validateUserTaskCreation({})).toEqual(
      expect.arrayContaining([
        'Título é obrigatório',
        'Cliente é obrigatório',
        'Data do pedido é obrigatória e deve ser uma data e hora válidas',
        'Data prevista de execução é obrigatória e deve ser uma data e hora válidas',
      ])
    );
  });

  it('rejects Atrasado as a stored state', () => {
    expect(validateUserTaskUpdate({ estado: 'Atrasado' as never })).toEqual(['Estado inválido']);
  });

  it('allows a partial update', () => {
    expect(validateUserTaskUpdate({ titulo: 'Novo' })).toEqual([]);
  });
});
