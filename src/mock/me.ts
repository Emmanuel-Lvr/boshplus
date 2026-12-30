import { useUserStore } from '@/store/user';

/** The student's first name and picture. The name is empty until they gave one. */
export function useMe(): { name: string; avatar: string | null } {
  const name = useUserStore((s) => s.name);
  const avatar = useUserStore((s) => s.avatar);
  return { name: name && name !== 'Student' ? name.trim().split(/\s+/)[0] : '', avatar };
}
