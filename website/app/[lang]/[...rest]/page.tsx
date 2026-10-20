import { notFound } from 'next/navigation';

/** Any address that is not a page shows the 404 page in its own language (app/[lang]/not-found.tsx). */
export default function UnknownPage() {
  notFound();
}
