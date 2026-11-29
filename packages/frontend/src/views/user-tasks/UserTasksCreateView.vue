<template>
  <ContentCreateTemplate
    content-type="user-tasks"
    create-title="Nova Tarefa"
    subtitle="Criar uma nova tarefa no sistema"
    cancel-route="/user-tasks"
    :form-sections="formSections"
    :is-saving="isSaving"
    :error="error"
    @create="handleCreate"
    @clear-error="error = null"
  >
    <template #field-technician="{ formData, updateFieldValue }">
      <UserTaskTechnicianSelect
        :model-value="formData?.technician"
        :collaborators="collaborators"
        @update:model-value="technician => updateFieldValue('technician', technician)"
      />
    </template>
  </ContentCreateTemplate>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import ContentCreateTemplate from '@/components/common/ContentCreateTemplate.vue';
import UserTaskTechnicianSelect from '@/components/user-tasks/UserTaskTechnicianSelect.vue';
import { buildUserTaskData, getUserTasksFormSections } from '@/config/user-tasks-form-sections';
import { useApi } from '@/composables/useApi';
import { useDailyRecordsFilters } from '@/composables/useDailyRecordsFilters';
import { useUserType } from '@/composables/useUserType';

const router = useRouter();
const api = useApi('user-tasks');
const { isAdmin } = useUserType();
const { collaborators, fetchCollaborators } = useDailyRecordsFilters();

const isSaving = ref(false);
const error = ref<string | null>(null);

// Only admins can change the technician
const formSections = computed(() => getUserTasksFormSections(isAdmin.value));

const handleCreate = async (formData: Record<string, any>) => {
  isSaving.value = true;
  error.value = null;

  await api
    .create({ data: buildUserTaskData(formData) } as any)
    .then(response => {
      if (!response) throw new Error('Erro ao criar tarefa');
      router.push(`/user-tasks/${response.uuid}`);
    })
    .catch((err: unknown) => {
      console.error('Error creating user task:', JSON.stringify({ message: (err as Error).message }, null, 2));
      error.value = err instanceof Error ? err.message : 'Erro ao criar tarefa';
    })
    .finally(() => {
      isSaving.value = false;
    });
};

onMounted(fetchCollaborators);
</script>
