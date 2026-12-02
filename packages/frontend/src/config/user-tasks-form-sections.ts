import type { FormSection } from '@/components/common/types';

// Current date and time in the value format of <input type="datetime-local">
export const getCurrentDateTimeLocal = (): string => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

// 'Atrasado' is derived from the planned date and is never offered here.
export const userTaskStateOptions = [
  { value: 'Em progresso', label: 'Em progresso' },
  { value: 'Concluída', label: 'Concluída' },
];

// The technician field is only offered to admins
export const getUserTasksFormSections = (isAdmin: boolean): FormSection[] => [
  {
    key: 'basic',
    title: 'Dados da Tarefa',
    description: 'Informação básica da tarefa',
    fields: [
      ...(isAdmin
        ? [
            {
              key: 'technician',
              label: 'Técnico Associado',
              type: 'custom' as const,
              fullWidth: true,
            },
          ]
        : []),
      {
        key: 'titulo',
        label: 'Título',
        type: 'text',
        required: true,
        fullWidth: true,
        placeholder: 'Título da tarefa',
      },
      {
        key: 'clientId',
        label: 'Cliente',
        type: 'custom',
        required: true,
        placeholder: 'Pesquisar cliente...',
      },
      {
        key: 'descricao',
        label: 'Descrição da Tarefa',
        type: 'textarea',
        fullWidth: true,
        rows: 4,
        placeholder: 'Descreva a tarefa...',
      },
    ],
  },
  {
    key: 'dateTime',
    title: 'Datas e Estado',
    description: 'Datas do pedido e da execução e estado da tarefa',
    fields: [
      {
        key: 'dataPedido',
        label: 'Data do Pedido',
        type: 'datetime-local',
        required: true,
        fullWidth: false,
        defaultValue: getCurrentDateTimeLocal(),
      },
      {
        key: 'dataPrevistaExecucao',
        label: 'Data Prevista de Execução',
        type: 'datetime-local',
        required: true,
        fullWidth: false,
      },
      {
        key: 'estado',
        label: 'Estado',
        type: 'select',
        required: true,
        fullWidth: false,
        options: userTaskStateOptions,
        defaultValue: 'Em progresso',
      },
    ],
  },
];

// Form values -> API data. The technician is only sent when an admin picked one (backend ignores it otherwise).
export const buildUserTaskData = (formData: Record<string, any>): Record<string, any> => ({
  technician: formData.technician || undefined,
  titulo: (formData.titulo || '').trim(),
  clientId: formData.clientId || '',
  descricao: formData.descricao || '',
  dataPedido: formData.dataPedido || '',
  dataPrevistaExecucao: formData.dataPrevistaExecucao || '',
  estado: formData.estado === 'Concluída' ? 'Concluída' : 'Em progresso',
});
