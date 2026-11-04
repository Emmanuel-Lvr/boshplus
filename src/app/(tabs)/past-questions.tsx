import { ExamCentre } from '@/components/exam-centre/ExamCentre';
import { PapersCatalogue } from '@/components/papers/PapersCatalogue';
import { useExamCentre } from '@/exam-centre/flag';

/** The Papers tab: the new Exam Centre when its switch is on (src/exam-centre/flag.ts), the Papers list otherwise. */
export default function PapersTab() {
  return useExamCentre() ? <ExamCentre /> : <PapersCatalogue />;
}
