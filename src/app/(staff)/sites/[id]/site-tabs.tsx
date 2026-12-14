"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { seg: "", label: "Overview" },
  { seg: "payments", label: "Money" },
  { seg: "expenses", label: "Expenses" },
  { seg: "updates", label: "Photos" },
  { seg: "labour", label: "Labour" },
  { seg: "materials", label: "Materials" },
  { seg: "tasks", label: "Tasks" },
];

/** Scrollable pill tabs under the white site header. */
export function SiteTabs({ id }: { id: string }) {
  const path = usePathname();
  const base = `/sites/${id}`;
  const active = path === base ? "" : path.slice(base.length + 1).split("/")[0];
  return (
    <nav className="no-print sticky top-[60px] z-10 border-b border-line bg-white/90 backdrop-blur-md">
      <div className="no-scrollbar mx-auto flex max-w-3xl gap-1.5 overflow-x-auto px-3 py-2">
        {TABS.map((t) => (
          <Link
            key={t.seg}
            href={t.seg ? `${base}/${t.seg}` : base}
            replace
            aria-current={t.seg === active ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              t.seg === active ? "bg-brand-600 text-white" : "bg-[#eef2f0] text-[#54656f]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
