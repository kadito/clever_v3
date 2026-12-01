/**
 * User Tasks API routes using the generic content route template
 * Non-admin users only see and edit their own tasks; only admins can change the technician.
 */

import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  createContentRoutes,
  createStandardContentConfig,
  contentErrorHandler,
  HttpValidationError,
} from './content-route-template';
import type { UserContext, UserTask, UserTaskData, TechnicianUser, StorageBucket, ApiResponse } from '@clever/shared';
import { validateUserTaskCreation, validateUserTaskUpdate, isAdmin } from '@clever/shared';
import { extractTechnicianUser } from '../utils/technician-assignment';

/**
 * Admins may pick the technician; everyone else gets the fallback.
 */
function resolveTechnician(
  requested: Partial<TechnicianUser> | undefined,
  fallback: TechnicianUser,
  userContext: UserContext
): TechnicianUser {
  if (!isAdmin(userContext.userType) || !requested?.userId) return fallback;
  return {
    userId: requested.userId,
    firstName: requested.firstName || '',
    lastName: requested.lastName || '',
    userType: requested.userType === 'Admin' ? 'Admin' : 'User',
  };
}

// 'Atrasado' is derived at read time and never stored: a submitted one becomes 'Em progresso'
function normaliseEstado(taskData: any): void {
  if (taskData.estado === 'Atrasado') taskData.estado = 'Em progresso';
}

function validateUserTaskCreate(requestData: any, userContext?: UserContext): void {
  if (!userContext) throw new Error('Utilizador não autenticado');
  const taskData = requestData.data || requestData;

  normaliseEstado(taskData);
  taskData.estado = taskData.estado || 'Em progresso';
  const errors = validateUserTaskCreation(taskData);
  if (errors.length > 0) throw new Error(errors[0]);

  const now = new Date().toISOString();
  taskData.technician = resolveTechnician(
    taskData.technician,
    extractTechnicianUser(userContext),
    userContext
  );
  taskData.dataCriacao = now;
  taskData.dataFinalizacao = taskData.estado === 'Concluída' ? now : undefined;
}

function validateUserTaskUpdateData(
  requestData: any,
  existingContent?: UserTask,
  userContext?: UserContext
): void {
  if (!userContext) throw new Error('Utilizador não autenticado');
  if (!existingContent) throw new HttpValidationError('Tarefa não encontrada', 404);
  const existing = existingContent.data;

  if (!isAdmin(userContext.userType) && existing.technician?.userId !== userContext.userId) {
    throw new HttpValidationError('Só pode editar as suas próprias tarefas', 403);
  }

  const taskData = requestData.data || requestData;
  normaliseEstado(taskData);
  const errors = validateUserTaskUpdate(taskData);
  if (errors.length > 0) throw new Error(errors[0]);

  // Protected fields: creation date is never editable, technician is admin-only
  taskData.technician = resolveTechnician(taskData.technician, existing.technician, userContext);
  taskData.dataCriacao = existing.dataCriacao;

  const estado = taskData.estado || existing.estado;
  taskData.estado = estado;
  taskData.dataFinalizacao =
    estado === 'Concluída' ? existing.dataFinalizacao || new Date().toISOString() : undefined;
}

function createUserTaskSearchText(data: UserTaskData): string {
  return [
    data.titulo,
    data.descricao,
    data.technician?.firstName,
    data.technician?.lastName,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

const userTasksRouter = new Hono();

userTasksRouter.use('*', contentErrorHandler);

// Most distant planned execution date first
const userTaskConfig = createStandardContentConfig<UserTask>('user-tasks', 'task-state-planned-date');
userTaskConfig.restrictToOwner = true;
userTaskConfig.extractSearchableText = (content: UserTask) => createUserTaskSearchText(content.data);
userTaskConfig.extractIndexFields = (content: UserTask) => {
  const data = content.data;
  return {
    titulo: data.titulo || '',
    clientId: data.clientId || '',
    technicianUserId: data.technician?.userId ?? null,
    technicianName: data.technician
      ? `${data.technician.firstName} ${data.technician.lastName}`.trim()
      : null,
    dataPedido: data.dataPedido || '',
    dataPrevistaExecucao: data.dataPrevistaExecucao || '',
    dataFinalizacao: data.dataFinalizacao || '',
    estado: data.estado,
  };
};
userTaskConfig.validateCreate = validateUserTaskCreate;
userTaskConfig.validateUpdate = validateUserTaskUpdateData;

userTasksRouter.route('/', createContentRoutes<UserTask>(userTaskConfig));

userTasksRouter.get('/collaborators', async (c: Context): Promise<Response> => {
  const r2Bucket = c.env?.R2_BUCKET as StorageBucket;
  if (!r2Bucket) {
    return c.json({ success: false, error: 'Storage not available', timestamp: new Date().toISOString() } satisfies ApiResponse, 500);
  }

  type CollaboratorEntry = { userId: string; name: string };
  let collaborators: CollaboratorEntry[] = [];
  let errorOccurred = false;

  await r2Bucket
    .get('indexes/user-tasks-index.json')
    .then(async (indexObject) => {
      if (!indexObject) return;
      const index = (await indexObject.json()) as { items: Array<{ isDeleted?: boolean; technicianUserId?: string | null; technicianName?: string | null }> };
      const seen = new Map<string, string>();
      for (const item of index.items) {
        if (item.isDeleted) continue;
        if (!item.technicianUserId || !item.technicianName) continue;
        if (!seen.has(item.technicianUserId)) seen.set(item.technicianUserId, item.technicianName);
      }
      collaborators = Array.from(seen, ([userId, name]) => ({ userId, name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-PT'));
    })
    .catch((error: unknown) => {
      console.error('Error fetching user-tasks collaborators:', error);
      errorOccurred = true;
    });

  if (errorOccurred) {
    return c.json({ success: false, error: 'Failed to retrieve collaborators', timestamp: new Date().toISOString() } satisfies ApiResponse, 500);
  }
  return c.json({ success: true, data: collaborators, timestamp: new Date().toISOString() } satisfies ApiResponse<CollaboratorEntry[]>);
});

export default userTasksRouter;
