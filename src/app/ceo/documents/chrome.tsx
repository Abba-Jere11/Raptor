import { PillButton } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export function OfficeHeading({
  id,
  children,
  className,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 id={id} className={cn("border-l-[3px] border-crimson pl-3 font-serif text-xl font-semibold", className)}>
      {children}
    </h2>
  );
}

export function OfficePanel({
  children,
  className,
  labelledBy,
}: {
  children: React.ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section aria-labelledby={labelledBy} className={cn("rounded-xl border border-[#e1e3e5] bg-white p-4 shadow-soft sm:p-5", className)}>
      {children}
    </section>
  );
}

export function OfficeEmpty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-md border border-dashed border-platinum px-4 py-8 text-center">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-xs text-slate">{detail}</p>
    </div>
  );
}

export function DocumentPageActions({ createHref, uploadHref }: { createHref: string; uploadHref: string }) {
  return (
    <div className="flex gap-2">
      <PillButton href={createHref} variant="primary" size="sm">
        Create
      </PillButton>
      <PillButton href={uploadHref} variant="outline" size="sm" arrow={false}>
        Upload
      </PillButton>
    </div>
  );
}
