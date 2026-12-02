/**
 * Tests for the user-tasks routes: ownership, admin-only technician, state handling and listing order
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import userTasksRouter from './user-tasks';

const currentUser = vi.hoisted(() => ({
  value: {
    userId: 'user-1',
    email: '',
    firstName: 'Ana',
    lastName: 'Silva',
    userType: 'User',
    sessionId: 's',
    isAuthenticated: true,
  },
}));

vi.mock('../middleware/clerk', () => ({
  requireAuth: vi.fn((c, next) => next()),
  requireUserContext: vi.fn(() => currentUser.value),
}));

const CLIENT_ID = '11111111-1111-4111-8111-111111111111';

function createMemoryBucket(): { get: any; put: any; delete: any; list: any } {
  const files = new Map<string, string>();
  return {
    get: vi.fn(async (key: string) =>
      files.has(key) ? { json: async () => JSON.parse(files.get(key) as string) } : null
    ),
    put: vi.fn(async (key: string, body: string) => {
      files.set(key, body);
    }),
    delete: vi.fn(),
    list: vi.fn(async () => ({ objects: [] })),
  };
}

function taskBody(overrides: Record<string, unknown> = {}): { data: Record<string, unknown> } {
  return {
    data: {
      titulo: 'Instalar impressora',
      clientId: CLIENT_ID,
      dataPedido: '2026-11-01T09:00',
      dataPrevistaExecucao: '2026-11-10T10:00',
      ...overrides,
    },
  };
}

describe('user-tasks routes', () => {
  const app = new Hono();
  app.route('/api/content/user-tasks', userTasksRouter);
  let env: { R2_BUCKET: ReturnType<typeof createMemoryBucket> };

  function request(method: string, path: string, body?: unknown): Promise<Response> {
    return app.request(
      `/api/content/user-tasks${path}`,
      {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      },
      env
    );
  }

  async function createTask(body: unknown): Promise<any> {
    const response = await request('POST', '', body);
    return (await response.json()).data;
  }

  beforeEach(() => {
    env = { R2_BUCKET: createMemoryBucket() };
    currentUser.value = { ...currentUser.value, userId: 'user-1', userType: 'User' };
  });

  it('assigns the task to the current user and ignores a technician sent by a non-admin', async () => {
    const task = await createTask(
      taskBody({ technician: { userId: 'user-2', firstName: 'Rui', lastName: 'Costa' } })
    );

    expect(task.data.technician.userId).toBe('user-1');
    expect(task.data.estado).toBe('Em progresso');
    expect(task.data.dataCriacao).toBeTruthy();
    expect(task.data.dataFinalizacao).toBeUndefined();
  });

  it('lets an admin assign the task to another collaborator', async () => {
    currentUser.value = { ...currentUser.value, userId: 'admin-1', userType: 'Admin' };
    const task = await createTask(
      taskBody({ technician: { userId: 'user-2', firstName: 'Rui', lastName: 'Costa' } })
    );

    expect(task.data.technician).toMatchObject({ userId: 'user-2', firstName: 'Rui' });
  });

  it('stores Atrasado as Em progresso on create and update', async () => {
    const task = await createTask(taskBody({ estado: 'Atrasado' }));
    expect(task.data.estado).toBe('Em progresso');

    const updated = (
      await (await request('PUT', `/${task.uuid}`, { data: { estado: 'Atrasado' } })).json()
    ).data;
    expect(updated.data.estado).toBe('Em progresso');
  });

  it('rejects a task without title', async () => {
    const response = await request('POST', '', taskBody({ titulo: '' }));

    expect(response.status).toBe(400);
  });

  it('lists only own tasks: Atrasado first, then Em progresso, then Concluída, latest planned date first in each group', async () => {
    await createTask(taskBody({ titulo: 'A', dataPrevistaExecucao: '2026-11-05T10:00' }));
    await createTask(taskBody({ titulo: 'B', dataPrevistaExecucao: '2026-11-20T10:00' }));
    await createTask(taskBody({ titulo: 'D', dataPrevistaExecucao: '2099-01-01T10:00' }));
    await createTask(taskBody({ titulo: 'E', dataPrevistaExecucao: '2099-06-01T10:00' }));
    await createTask(
      taskBody({ titulo: 'C', dataPrevistaExecucao: '2026-11-30T10:00', estado: 'Concluída' })
    );
    currentUser.value = { ...currentUser.value, userId: 'user-2' };
    await createTask(taskBody({ titulo: 'Other user' }));
    currentUser.value = { ...currentUser.value, userId: 'user-1' };

    const all = await (await request('GET', '')).json();
    const open = await (await request('GET', '?hideCompleted=true')).json();

    expect(all.data.map((t: any) => t.data.titulo)).toEqual(['B', 'A', 'E', 'D', 'C']);
    expect(open.data.map((t: any) => t.data.titulo)).toEqual(['B', 'A', 'E', 'D']);
  });

  it('lets an admin list everything and filter by collaborator', async () => {
    await createTask(taskBody({ titulo: 'Mine' }));
    currentUser.value = { ...currentUser.value, userId: 'user-2' };
    await createTask(taskBody({ titulo: 'Theirs' }));
    currentUser.value = { ...currentUser.value, userId: 'admin-1', userType: 'Admin' };

    const all = await (await request('GET', '')).json();
    const filtered = await (await request('GET', '?collaborator=user-2')).json();

    expect(all.pagination.total).toBe(2);
    expect(filtered.data.map((t: any) => t.data.titulo)).toEqual(['Theirs']);
  });

  it('denies a non-admin reading or editing another user task', async () => {
    currentUser.value = { ...currentUser.value, userId: 'user-2' };
    const task = await createTask(taskBody());
    currentUser.value = { ...currentUser.value, userId: 'user-1' };

    const read = await request('GET', `/${task.uuid}`);
    const edit = await request('PUT', `/${task.uuid}`, { data: { titulo: 'x' } });

    expect(read.status).toBe(403);
    expect(edit.status).toBe(403);
  });

  it('sets dataFinalizacao when completed, keeps dataCriacao and technician, clears it on reopen', async () => {
    const task = await createTask(taskBody());

    const done = (
      await (
        await request('PUT', `/${task.uuid}`, {
          data: {
            estado: 'Concluída',
            dataCriacao: '1999-01-01T00:00:00.000Z',
            technician: { userId: 'user-9' },
          },
        })
      ).json()
    ).data;
    const reopened = (
      await (await request('PUT', `/${task.uuid}`, { data: { estado: 'Em progresso' } })).json()
    ).data;

    expect(done.data.dataFinalizacao).toBeTruthy();
    expect(done.data.dataCriacao).toBe(task.data.dataCriacao);
    expect(done.data.technician.userId).toBe('user-1');
    expect(reopened.data.dataFinalizacao).toBeUndefined();
  });
});
