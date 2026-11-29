<template>
  <ContentDetailTemplate
    :item="task"
    :is-loading="isLoading"
    :error="error"
    back-route="/user-tasks"
    :show-edit-button="true"
    :show-delete-button="true"
    :get-title="getTaskTitle"
    :get-subtitle="getTaskSubtitle"
    :get-status="getTaskStatus"
    :get-sections="getTaskSections"
    delete-button-text="Eliminar"
    @edit="router.push(`/user-tasks/${route.params.uuid}/editar`)"
    @delete="showDeleteConfirm = true"
    @back="router.push('/user-tasks')"
    @clear-error="error = null"
  />

  <ConfirmationDialog
    :is-open="showDeleteConfirm"
    title="Confirmar Eliminação"
    message="Tem a certeza que pretende eliminar esta tarefa?"
    :is-loading="isDeleting"
    confirm-text="Confirmar"
    cancel-text="Cancelar"
    @confirm="confirmDelete"
    @cancel="showDeleteConfirm = false"
    @close="showDeleteConfirm = false"
  />
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { BaseContent, ContentWithRelations, UserTask } from '@clever/shared';
import { getUserTaskState } from '@clever/shared';
import ContentDetailTemplate from '@/components/common/ContentDetailTemplate.vue';
import ConfirmationDialog from '@/components/common/ConfirmationDialog.vue';
import { useApi } from '@/composables/useApi';

type TaskItem = ContentWithRelations<UserTask['data']>;

const route = useRoute();
const router = useRouter();
const api = useApi<UserTask>('user-tasks');

const isLoading = ref(false);
const error = ref<string | null>(null);
const isDeleting = ref(false);
const showDeleteConfirm = ref(false);

const task = computed(() => api.currentItem.value as TaskItem | null);

const formatDateTime = (value?: string): string =>
  value ? new Date(value).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '-';

const getClientName = (item: TaskItem): string => {
  const client = item.relations?.client;
  if (client && typeof client === 'object' && 'nomeEmpresa' in client) {
    return (client.nomeComercial || client.nomeEmpresa) as string;
  }
  return 'Cliente não encontrado';
};

const getTaskTitle = (item: BaseContent): string => (item as TaskItem).data.titulo;

const getTaskSubtitle = (item: BaseContent): string => getClientName(item as TaskItem);

const getTaskStatus = (item: BaseContent): string => getUserTaskState((item as TaskItem).data);

const getTaskSections = (item: BaseContent) => {
  const { data } = item as TaskItem;
  const technician = data.technician
    ? `${data.technician.firstName} ${data.technician.lastName}`.trim()
    : 'Não atribuído';

  return [
    {
      key: 'task',
      title: 'Dados da Tarefa',
      fields: [
        { key: 'technician', label: 'Técnico Associado', value: technician },
        { key: 'client', label: 'Cliente', value: getClientName(item as TaskItem) },
        { key: 'descricao', label: 'Descrição da Tarefa', value: data.descricao || '-' },
        { key: 'estado', label: 'Estado', value: getUserTaskState(data) },
      ],
    },
    {
      key: 'dates',
      title: 'Datas',
      fields: [
        { key: 'dataCriacao', label: 'Data de Criação', value: formatDateTime(data.dataCriacao) },
        { key: 'dataPedido', label: 'Data do Pedido', value: formatDateTime(data.dataPedido) },
        {
          key: 'dataPrevistaExecucao',
          label: 'Data Prevista de Execução',
          value: formatDateTime(data.dataPrevistaExecucao),
        },
        {
          key: 'dataFinalizacao',
          label: 'Data de Finalização',
          value: formatDateTime(data.dataFinalizacao),
        },
      ],
    },
  ];
};

const confirmDelete = async () => {
  if (!task.value) return;
  isDeleting.value = true;

  await api
    .remove(task.value.uuid)
    .then(success => {
      if (!success) throw new Error('Não foi possível eliminar esta tarefa.');
      router.push('/user-tasks');
    })
    .catch((err: unknown) => {
      console.error('Error deleting user task:', JSON.stringify({ message: (err as Error).message }, null, 2));
      error.value = err instanceof Error ? err.message : 'Erro ao eliminar tarefa';
      showDeleteConfirm.value = false;
    })
    .finally(() => {
      isDeleting.value = false;
    });
};

onMounted(async () => {
  isLoading.value = true;
  await api
    .fetchById(route.params.uuid as string)
    .catch((err: unknown) => {
      error.value = err instanceof Error ? err.message : 'Erro ao carregar tarefa';
    })
    .finally(() => {
      isLoading.value = false;
    });
});
</script>
