/** Limits shared by the AI output check, the save endpoint and bank edits. */
export const OPTIONS_PER_QUESTION = 4;
export const MAX_TEXTO_LEN = 500;
export const MAX_OPCION_LEN = 200;
export const MAX_QUESTIONS = 30;

/**
 * Every query that offers or counts questions must include this: archived ones
 * only exist to keep the answer history.
 */
export const ACTIVE_QUESTION = { archivada: false } as const;

/** Questions of a teacher that a classroom can play: its own and the common ones. */
export const classroomQuestions = (
  teacherId: string,
  paraleloId: string | null,
) => ({
  teacher_id: teacherId,
  ...(paraleloId
    ? { OR: [{ paralelo_id: paraleloId }, { paralelo_id: null }] }
    : {}),
});

export const areDistinct = (options: string[]): boolean =>
  new Set(options).size === options.length;
