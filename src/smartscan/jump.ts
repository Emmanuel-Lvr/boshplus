import { create } from 'zustand';

/**
 * "Open on page 3" from a question's details: the reader underneath listens and turns to that page in Original mode.
 * `nonce` changes on every request so asking for the same page twice still works.
 */
interface ReaderJump {
  paperId: string | null;
  page: number;
  nonce: number;
  jump: (paperId: string, page: number) => void;
}

export const useReaderJump = create<ReaderJump>()((set) => ({
  paperId: null,
  page: 1,
  nonce: 0,
  jump: (paperId, page) => set((s) => ({ paperId, page, nonce: s.nonce + 1 })),
}));
