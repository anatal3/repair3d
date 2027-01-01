import Link from "next/link";

export default function NotFound() {
  return (
    <section className="py-10 text-center">
      <h1 className="font-display text-3xl">این صفحه وجود ندارد</h1>
      <p className="mt-2"><Link href="/" className="underline underline-offset-4">رفتن به جستجو</Link></p>
    </section>
  );
}
