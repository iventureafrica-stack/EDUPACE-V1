export interface TutorTurn {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * External Gemini Developer API calls are intentionally disabled inside EduPACE
 * to comply with Google Gemini API terms regarding applications accessed by minors
 * and to ensure zero unexpected API charges.
 *
 * This handler provides deterministic local study guidance without sending any
 * student or institutional data to external AI services.
 */
export async function runGuidedTutor(params: {
  studentName: string;
  subjectName: string;
  topic?: string;
  question: string;
  assessmentMode: boolean;
  history?: TutorTurn[];
}): Promise<string> {
  const focus = params.topic ? `${params.subjectName} — ${params.topic}` : params.subjectName;
  if (params.assessmentMode) {
    return [
      `Protected Assessment Mode (${focus}): External AI assistance is disabled in EduPACE.`,
      '',
      'Recommended next steps:',
      '1. Re-read the assessment instructions carefully and identify the key concept being tested.',
      '2. Review your own class notes, approved course materials, and completed practice exercises.',
      '3. If any instruction is unclear, raise a question with your assigned teacher or supervisor.',
    ].join('\n');
  }
  return [
    `Local Study Guide (${focus}): External Gemini AI is disabled in EduPACE to protect learner privacy and comply with minor-access terms.`,
    '',
    'To work through your question independently:',
    '1. Break the problem into smaller steps and underline the exact information given.',
    '2. Check your Subject Workspace course materials and prior marked feedback.',
    '3. Write your attempted working in your Student Notebook, then message your assigned teacher or learning supervisor for verification.',
  ].join('\n');
}
