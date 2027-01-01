"use client";

import { Button } from "@/components/ui";

export default function Failure({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="py-10 text-center">
      <h1 className="font-display text-3xl">پایگاه داده خوانده نشد</h1>
      <p className="mt-2 mb-5">شاید برنامه هنوز در حال راه افتادن است. اگر تکرار شد، فضای خالی دیسک را ببینید.</p>
      <Button look="solid" onClick={reset}>دوباره امتحان کن</Button>
    </section>
  );
}
