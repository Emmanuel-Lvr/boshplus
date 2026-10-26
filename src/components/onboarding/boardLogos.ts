import type { AcademicPath } from '@/academic';
import { boardLogos } from '@/assets';
import type { ExamFamily } from '@/data/onboarding';

const CGCEB = { source: boardLogos.cgceb, label: 'Cameroon GCE Board logo' };
const MINESUP = { source: boardLogos.minesup, label: 'Ministry of Higher Education (MINESUP) logo' };

/** Each exam's board, shown on its card: the Cameroon GCE Board sets the GCE, the Ministry of Higher Education the HND and BTS. */
export const FAMILY_LOGO: Record<ExamFamily, { source: number; label: string }> = { gce: CGCEB, hnd: MINESUP, bts: MINESUP };

export const PATH_LOGO: Record<AcademicPath, { source: number; label: string }> = { GCE_OL: CGCEB, GCE_AL: CGCEB, HND: MINESUP, BTS: MINESUP };
