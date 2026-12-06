import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link href="/" className="btn">Go home</Link>
    </main>
  );
}
