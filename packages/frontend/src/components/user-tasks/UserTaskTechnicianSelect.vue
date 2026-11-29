<template>
  <select
    :value="modelValue?.userId || currentUserId"
    class="form-select"
    @change="handleChange"
  >
    <option
      v-for="option in options"
      :key="option.userId"
      :value="option.userId"
    >
      {{ option.name }}
    </option>
  </select>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { TechnicianUser } from '@clever/shared';
import { useAuth } from '@/composables/useAuth';

interface Collaborator {
  userId: string;
  name: string;
}

const props = defineProps<{
  modelValue?: TechnicianUser | null;
  collaborators: Collaborator[];
}>();

const emit = defineEmits<{
  'update:modelValue': [technician: TechnicianUser];
}>();

const { user } = useAuth();
const currentUserId = computed(() => user.value?.userId || '');

// Current user and the task's current technician are always selectable
const options = computed((): Collaborator[] => {
  const known = [...props.collaborators];
  const extra: Collaborator[] = [];
  if (user.value) {
    extra.push({
      userId: user.value.userId,
      name: `${user.value.firstName} ${user.value.lastName}`.trim(),
    });
  }
  if (props.modelValue) {
    extra.push({
      userId: props.modelValue.userId,
      name: `${props.modelValue.firstName} ${props.modelValue.lastName}`.trim(),
    });
  }
  extra.forEach(option => {
    if (!known.some(item => item.userId === option.userId)) known.push(option);
  });
  return known;
});

const handleChange = (event: Event): void => {
  const selected = options.value.find(
    option => option.userId === (event.target as HTMLSelectElement).value
  );
  if (!selected) return;
  const [firstName, ...rest] = selected.name.split(' ');
  emit('update:modelValue', {
    userId: selected.userId,
    firstName,
    lastName: rest.join(' '),
    userType: 'User',
  });
};
</script>
