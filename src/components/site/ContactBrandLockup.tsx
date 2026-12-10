import Image from "next/image";

export function ContactBrandLockup({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const onDark = tone === "light";
  return (
    <span className="inline-flex items-center gap-2.5" role="img" aria-label="Raptors Auto Group">
      <Image
        src={onDark ? "/brand/emblem-dark.png" : "/brand/emblem-light.png"}
        alt=""
        width={64}
        height={64}
        className="h-12 w-14 object-contain"
      />
      <span className={`leading-none ${onDark ? "text-white" : "text-charcoal"}`}>
        <span className="block font-display text-[18px] font-bold tracking-[0.04em]">RAPTORS</span>
        <span className={`mt-0.5 block text-[10px] font-semibold tracking-[0.16em] ${onDark ? "text-white/85" : "text-charcoal"}`}>
          AUTO GROUP
        </span>
      </span>
    </span>
  );
}
