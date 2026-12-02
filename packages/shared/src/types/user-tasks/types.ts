import type { BaseContent, TechnicianUser } from '../../types';

// Stored states. 'Atrasado' is never stored: it is derived from the planned execution date.
export const USER_TASK_STORED_STATES = ['Em progresso', 'Concluída'] as const;
export type UserTaskStoredState = (typeof USER_TASK_STORED_STATES)[number];
export type UserTaskState = UserTaskStoredState | 'Atrasado';

export interface UserTaskData {
  technician: TechnicianUser; // Collaborator the task belongs to
  titulo: string;
  clientId: string;
  descricao?: string;
  dataCriacao: string; // ISO date and time, set by the backend
  dataPedido: string; // Date and time (datetime-local)
  dataPrevistaExecucao: string; // Date and time (datetime-local)
  dataFinalizacao?: string; // ISO date and time, set by the backend when estado becomes 'Concluída'
  estado: UserTaskStoredState;
}

export interface UserTask extends BaseContent {
  contentType: 'user-tasks';
  data: UserTaskData;
}
