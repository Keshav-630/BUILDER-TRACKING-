import Link from "next/link";
import { requireUser, ADMIN_ONLY } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MODEL_LABELS, type AuditedModel } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Page, Empty, Badge } from "@/components/ui";

const SKIP = new Set(["id", "createdAt", "updatedAt", "createdById", "passwordHash"]);

function changes(before: unknown, after: unknown) {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const out: { k: string; from: unknown; to: unknown }[] = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (SKIP.has(k)) continue;
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push({ k, from: b[k], to: a[k] });
  }
  return out;
}

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? v.slice(0, 10) : String(v));

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string; entity?: string }> }) {
  await requireUser(ADMIN_ONLY);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const logs = await prisma.auditLog.findMany({
    where: sp.entity ? { entity: sp.entity } : {},
    include: { user: { select: { name: true } } },
    orderBy: { at: "desc" },
    take: 50,
    skip: (page - 1) * 50,
  });
  return (
    <>
      <PageHeader title="Change history" subtitle="Every change, who and when" back="/more" />
      <Page>
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3">
          <Link href="/audit" className={`chip whitespace-nowrap px-3 py-1.5 ${!sp.entity ? "bg-brand-100 text-brand-800" : "bg-white ring-1 ring-gray-200"}`}>
            All
          </Link>
          {(["clientPayment", "expense", "paymentStage", "labourPayment", "purchase", "vendorPayment", "site", "user"] as AuditedModel[]).map((m) => (
            <Link key={m} href={`/audit?entity=${m}`} className={`chip whitespace-nowrap px-3 py-1.5 ${sp.entity === m ? "bg-brand-100 text-brand-800" : "bg-white ring-1 ring-gray-200"}`}>
              {MODEL_LABELS[m]}
            </Link>
          ))}
        </div>
        {logs.length === 0 ? (
          <Empty>No changes recorded.</Empty>
        ) : (
          <div className="space-y-2">
            {logs.map((l) => {
              const diff = l.action === "update" ? changes(l.before, l.after) : [];
              return (
                <div key={l.id} className="card p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <b>{l.user?.name ?? "System"}</b>{" "}
                      <Badge tone={l.action === "delete" ? "red" : l.action === "create" ? "green" : l.action === "restore" ? "blue" : "gray"}>{l.action}</Badge>{" "}
                      {MODEL_LABELS[l.entity as AuditedModel] ?? l.entity}
                    </div>
                    <div className="shrink-0 text-xs text-gray-400">{fmtDateTime(l.at)}</div>
                  </div>
                  {l.action === "create" && l.after && (
                    <div className="mt-1 truncate text-xs text-gray-500">
                      {["name", "title", "amount", "category", "material", "note", "status"]
                        .map((k) => (l.after as Record<string, unknown>)[k])
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                  {diff.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs">
                      {diff.slice(0, 6).map((c) => (
                        <li key={c.k}>
                          <span className="text-gray-500">{c.k}:</span> <span className="text-red-600 line-through">{show(c.from)}</span> → <span className="text-green-700">{show(c.to)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="flex justify-between">
          {page > 1 ? (
            <Link href={`/audit?page=${page - 1}${sp.entity ? `&entity=${sp.entity}` : ""}`} className="btn-light btn-sm">
              ‹ Newer
            </Link>
          ) : (
            <span />
          )}
          {logs.length === 50 && (
            <Link href={`/audit?page=${page + 1}${sp.entity ? `&entity=${sp.entity}` : ""}`} className="btn-light btn-sm">
              Older ›
            </Link>
          )}
        </div>
      </Page>
    </>
  );
}
