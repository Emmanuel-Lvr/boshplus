import type { useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { MAX_PROJECTS, useCodeStore } from '@/studytools/code/store';
import type { LanguageId } from '@/studytools/code/languages';
import { templatesFor, type Template } from '@/studytools/code/templates';

/** Opens a project in the screen that suits its language. */
export function openProject(router: Router, projectId: string, language: LanguageId, replace = false): void {
  const href = { pathname: language === 'web' ? '/study-tools/web-playground' : '/study-tools/code-editor', params: { project: projectId } } as const;
  if (replace) router.replace(href);
  else router.push(href);
}

type Router = ReturnType<typeof useRouter>;

const fullMessage = `This phone already holds ${MAX_PROJECTS} projects. Open one and choose "Delete project" from its menu to make room.`;

/** Starts a project from a template and opens it. */
export function startFromTemplate(router: Router, template: Template): void {
  const id = useCodeStore.getState().createProject({ language: template.language, name: template.title, files: template.files, stdin: template.stdin, templateId: template.id });
  if (!id) {
    Alert.alert('Too many projects', fullMessage);
    return;
  }
  openProject(router, id, template.language);
}

/** Starts an empty project (the language's first, blank-ish template). */
export function startBlank(router: Router, language: LanguageId): void {
  const template = templatesFor(language)[0];
  if (template) startFromTemplate(router, template);
}

/** Opens a practice exercise (its saved attempt, or a fresh one from the starter). */
export function startExercise(router: Router, exerciseId: string, language: LanguageId): void {
  const id = useCodeStore.getState().openExercise(exerciseId);
  if (!id) {
    Alert.alert('Too many projects', fullMessage);
    return;
  }
  openProject(router, id, language);
}
