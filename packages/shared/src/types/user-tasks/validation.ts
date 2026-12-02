import { validateRelationFields } from '../../relation-validation.js';
import { USER_TASK_STORED_STATES } from './types';
import type { UserTaskData, UserTaskState } from './types';

/**
 * Derives the state shown to the user.
 * 'Atrasado' = not 'Concluída' and planned execution date before now.
 */
export function getUserTaskState(
  data: Pick<UserTaskData, 'estado' | 'dataPrevistaExecucao'>,
  now: Date = new Date()
): UserTaskState {
  if (data.estado === 'Concluída') return 'Concluída';
  const plannedDate = new Date(data.dataPrevistaExecucao);
  if (!Number.isNaN(plannedDate.getTime()) && plannedDate < now) return 'Atrasado';
  return 'Em progresso';
}

function isValidDateTime(value: unknown): boolean {
  return typeof value === 'string' && value !== '' && !Number.isNaN(new Date(value).getTime());
}

/**
 * Validates the fields the user can edit. Returns Portuguese messages.
 * Fields in `data` that are absent are only checked when `requireAll` is false.
 */
function validateUserTask(data: Partial<UserTaskData>, requireAll: boolean): string[] {
  const errors: string[] = [];
  const isMissing = (key: keyof UserTaskData): boolean =>
    requireAll ? !data[key] : key in data && !data[key];

  if (isMissing('titulo') || (data.titulo !== undefined && data.titulo.trim() === '')) {
    errors.push('Título é obrigatório');
  }
  if (isMissing('clientId')) errors.push('Cliente é obrigatório');
  if (isMissing('dataPedido') || (data.dataPedido && !isValidDateTime(data.dataPedido))) {
    errors.push('Data do pedido é obrigatória e deve ser uma data e hora válidas');
  }
  if (
    isMissing('dataPrevistaExecucao') ||
    (data.dataPrevistaExecucao && !isValidDateTime(data.dataPrevistaExecucao))
  ) {
    errors.push('Data prevista de execução é obrigatória e deve ser uma data e hora válidas');
  }
  if (data.estado !== undefined && !USER_TASK_STORED_STATES.includes(data.estado)) {
    errors.push('Estado inválido');
  }

  errors.push(...validateRelationFields('user-tasks', data));
  return errors;
}

export function validateUserTaskCreation(data: Partial<UserTaskData>): string[] {
  return validateUserTask(data, true);
}

export function validateUserTaskUpdate(data: Partial<UserTaskData>): string[] {
  return validateUserTask(data, false);
}
