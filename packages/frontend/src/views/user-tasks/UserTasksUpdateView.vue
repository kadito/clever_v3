<template>
  <div>
    <p
      v-if="loading"
      class="p-4"
    >
      A carregar tarefa...
    </p>

    <ErrorComponent
      v-if="error && !task"
      :error="error"
      @close="saveError = null"
    />

    <ContentUpdateTemplate
      v-if="!loading && task"
      :item="task"
      content-type="user-tasks"
      :form-sections="formSections"
      :initial-data="initialFormData"
      :is-saving="isSaving"
      :error="error"
      edit-title="Atualizar Tarefa"
      subtitle="Editar informações da tarefa"
      :cancel-route="`/user-tasks/${task.uuid}`"
      @update="handleUpdate"
      @clear-error="saveError = null"
    >
      <template #field-technician="{ formData, updateFieldValue }">
        <UserTaskTechnicianSelect
          :model-value="formData?.technician"
          :collaborators="collaborators"
          @update:model-value="technician => updateFieldValue('technician', technician)"
        />
      </template>
    </ContentUpdateTemplate>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { ContentWithRelations, UserTask } from '@clever/shared';
import ContentUpdateTemplate from '@/components/common/ContentUpdateTemplate.vue';
import ErrorComponent from '@/components/common/ErrorComponent.vue';
import UserTaskTechnicianSelect from '@/components/user-tasks/UserTaskTechnicianSelect.vue';
import { buildUserTaskData, getUserTasksFormSections } from '@/config/user-tasks-form-sections';
import { useApi } from '@/composables/useApi';
import { useDailyRecordsFilters } from '@/composables/useDailyRecordsFilters';
import { useUserType } from '@/composables/useUserType';

const route = useRoute();
const router = useRouter();
const {
  fetchById,
  update,
  currentItem,
  loading: apiLoading,
  error: apiError,
} = useApi<ContentWithRelations<UserTask['data']>>('user-tasks');
const { isAdmin } = useUserType();
const { collaborators, fetchCollaborators } = useDailyRecordsFilters();

const isSaving = ref(false);
const saveError = ref<string | null>(null);

const task = computed(() => currentItem.value);
const loading = computed(() => apiLoading.loading.value);
const error = computed(() => saveError.value || apiError.value?.message || null);

// Only admins can change the technician
const formSections = computed(() => getUserTasksFormSections(isAdmin.value));

const initialFormData = computed(() => {
  if (!task.value) return {};
  const data = task.value.data;
  return {
    technician: data.technician,
    titulo: data.titulo,
    clientId: data.clientId,
    descricao: data.descricao || '',
    dataPedido: data.dataPedido,
    dataPrevistaExecucao: data.dataPrevistaExecucao,
    estado: data.estado,
  };
});

const handleUpdate = async (formData: Record<string, any>) => {
  if (!task.value) return;
  const uuid = task.value.uuid;
  isSaving.value = true;
  saveError.value = null;

  await update(uuid, { data: buildUserTaskData(formData) } as Partial<
    ContentWithRelations<UserTask['data']>
  >)
    .then(updated => {
      if (!updated) throw new Error('Erro ao atualizar tarefa');
      router.push(`/user-tasks/${uuid}`);
    })
    .catch((err: unknown) => {
      console.error('Error updating user task:', JSON.stringify({ message: (err as Error).message }, null, 2));
      saveError.value = err instanceof Error ? err.message : 'Erro ao atualizar tarefa';
    })
    .finally(() => {
      isSaving.value = false;
    });
};

onMounted(() => {
  fetchById(route.params.uuid as string);
  fetchCollaborators();
});
</script>
