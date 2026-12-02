<template>
  <ContentListTemplate
    :items="api.items.value"
    :is-loading="isLoading"
    :error="error"
    display-name="Lista de tarefas do Utilizador"
    back-route="/"
    :search-query="searchQuery"
    search-placeholder="Pesquisar tarefas..."
    :show-create-button="true"
    create-button-text="Criar Tarefa"
    empty-icon="✅"
    empty-title="Nenhuma tarefa encontrada"
    :empty-message="showAll ? 'Não há tarefas registadas.' : 'Não há tarefas por concluir.'"
    empty-search-message="Não foram encontradas tarefas com o termo pesquisado."
    :get-item-title="getTaskTitle"
    :get-item-subtitle="getTaskSubtitle"
    :get-item-meta1="getTaskMeta1"
    :get-item-meta2="getTaskMeta2"
    :get-item-class="getTaskClass"
    :current-page="api.pagination.value.page"
    :total-pages="api.pagination.value.totalPages"
    :total-count="api.pagination.value.total"
    :items-per-page="itemsPerPage"
    :show-pagination="api.pagination.value.total > 0"
    @search="query => (searchQuery = query)"
    @clear-search="searchQuery = ''"
    @item-click="item => router.push(`/user-tasks/${item.uuid}`)"
    @create="router.push('/user-tasks/criar')"
    @edit="item => router.push(`/user-tasks/${item.uuid}/editar`)"
    @page-change="loadTasks"
    @items-per-page-change="limit => (itemsPerPage = limit)"
    @clear-error="error = null"
  >
    <template #filters>
      <div class="flex flex-col sm:flex-row gap-3 w-full">
        <div
          v-if="isAdmin"
          class="flex flex-col gap-1 flex-1"
        >
          <label
            for="filter-collaborator"
            class="text-sm font-medium text-gray-700"
          >
            Técnico
          </label>
          <select
            id="filter-collaborator"
            v-model="selectedCollaborator"
            class="form-select min-h-[44px]"
          >
            <option value="">
              Todos os técnicos
            </option>
            <option
              v-for="collaborator in collaborators"
              :key="collaborator.userId"
              :value="collaborator.userId"
            >
              {{ collaborator.name }}
            </option>
          </select>
        </div>
        <label class="flex items-center gap-2 min-h-[44px] text-sm font-medium text-gray-700">
          <input
            v-model="showAll"
            type="checkbox"
            class="w-5 h-5"
          >
          Mostrar tarefas concluídas
        </label>
      </div>
    </template>
  </ContentListTemplate>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import type { BaseContent, ContentWithRelations, UserTask } from '@clever/shared';
import { getUserTaskState } from '@clever/shared';
import ContentListTemplate from '@/components/common/ContentListTemplate.vue';
import { useApi } from '@/composables/useApi';
import { useUserType } from '@/composables/useUserType';

type TaskItem = ContentWithRelations<UserTask['data']>;

const router = useRouter();
const api = useApi<UserTask>('user-tasks');
const { isAdmin } = useUserType();
const collaborators = ref<{ userId: string; name: string }[]>();

const isLoading = ref(false);
const error = ref<string | null>(null);
const searchQuery = ref('');
const selectedCollaborator = ref('');
const showAll = ref(false);
const itemsPerPage = ref(10);

const formatDateTime = (value: string): string =>
  value ? new Date(value).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '';

const getTaskTitle = (item: BaseContent): string => (item as TaskItem).data.titulo;

const getTaskSubtitle = (item: BaseContent): string => {
  const task = item as TaskItem;
  const client = task.relations?.client;
  if (client && typeof client === 'object' && 'nomeEmpresa' in client) {
    return (client.nomeComercial || client.nomeEmpresa) as string;
  }
  return 'Cliente não encontrado';
};

const getTaskMeta1 = (item: BaseContent): string => {
  const { technician, estado, dataPrevistaExecucao } = (item as TaskItem).data;
  const name = technician ? `${technician.firstName} ${technician.lastName}`.trim() : 'Não atribuído';
  return `${name} • ${getUserTaskState({ estado, dataPrevistaExecucao })}`;
};

const getTaskMeta2 = (item: BaseContent): string => {
  const task = (item as TaskItem).data;
  return `Pedido: ${formatDateTime(task.dataPedido)} • Prevista: ${formatDateTime(task.dataPrevistaExecucao)}`;
};

// Done tasks are green and overdue tasks orange; tasks in progress keep the default white
const getTaskClass = (item: BaseContent): string => {
  const { estado, dataPrevistaExecucao } = (item as TaskItem).data;
  const state = getUserTaskState({ estado, dataPrevistaExecucao });
  if (state === 'Concluída') return 'content-list-item--done';
  if (state === 'Atrasado') return 'content-list-item--overdue';
  return '';
};

// Done tasks are hidden unless the filter is on; non-admins are limited to their own tasks by the backend
const loadTasks = async (page = 1): Promise<void> => {
  isLoading.value = true;
  error.value = null;

  await api
    .fetchList({
      page,
      limit: itemsPerPage.value,
      search: searchQuery.value,
      ...(isAdmin.value && selectedCollaborator.value && { collaborator: selectedCollaborator.value }),
      ...(!showAll.value && { hideCompleted: true }),
    } as Record<string, unknown>)
    .catch((err: unknown) => {
      console.error('Error loading user tasks:', JSON.stringify({ message: (err as Error).message }, null, 2));
      error.value = err instanceof Error ? err.message : 'Erro ao carregar tarefas';
    })
    .finally(() => {
      isLoading.value = false;
    });
};

watch([searchQuery, selectedCollaborator, showAll, itemsPerPage], () => loadTasks(1));

onMounted(() => {
  loadTasks();
  fetch('/api/content/user-tasks/collaborators')
    .then(r => r.json() as Promise<{ success: boolean; data: { userId: string; name: string }[] }>)
    .then(data => { if (data.success) collaborators.value = data.data; })
    .catch(() => {});
});
</script>
