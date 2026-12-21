import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-surface p-6 text-center shadow-soft">
      <h1 className="text-2xl font-bold">404</h1>
      <Link href="/admin" className="mt-4 inline-block text-blue underline">
        Yölçi admin
      </Link>
    </div>
  );
}
