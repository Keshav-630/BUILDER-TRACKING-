import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { num, rupees, fmtDate, payModeLabel } from "@/lib/format";
import { PrintButton } from "./print-button";

function inWords(n: number): string {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? " " + a[x % 10] : ""}`);
  const three = (x: number) => (x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? " " + two(x % 100) : ""}` : two(x));
  n = Math.floor(n);
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const cr = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const th = Math.floor((n % 1e5) / 1e3);
  const rest = n % 1e3;
  if (cr) parts.push(`${three(cr)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (th) parts.push(`${two(th)} Thousand`);
  if (rest) parts.push(three(rest));
  return parts.join(" ");
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const p = await prisma.clientPayment.findFirst({
    where: { id, deletedAt: null, site: siteScope(u) },
    include: { site: { include: { client: true } }, stage: true },
  });
  if (!p) notFound();
  const company = process.env.COMPANY_NAME ?? "";
  const back = u.role === "CLIENT" ? "/my" : `/sites/${p.siteId}/payments`;

  return (
    <main className="mx-auto max-w-xl p-4">
      <div className="no-print mb-4 flex gap-2">
        <Link href={back} className="btn-light btn-sm">
          ‹ Back
        </Link>
        <PrintButton />
      </div>
      <div className="card p-6">
        <div className="flex items-start justify-between border-b pb-4">
          <div>
            <h1 className="text-xl font-bold">{company}</h1>
            <p className="text-sm text-gray-500">{process.env.COMPANY_ADDRESS ?? ""}</p>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-gray-500">Payment receipt</div>
            <div className="font-mono font-bold">#{String(p.receiptNo).padStart(5, "0")}</div>
            <div className="text-sm">{fmtDate(p.date)}</div>
          </div>
        </div>
        <div className="space-y-3 py-4 text-sm">
          <p>
            Received with thanks from <b>{p.site.client?.name ?? "—"}</b> the sum of
          </p>
          <p className="text-3xl font-bold">{rupees(p.amount)}</p>
          <p className="italic text-gray-600">Rupees {inWords(num(p.amount))} only</p>
          <table className="w-full">
            <tbody>
              <tr>
                <td className="py-1 text-gray-500">Building</td>
                <td className="py-1 text-right font-medium">{p.site.name}</td>
              </tr>
              <tr>
                <td className="py-1 text-gray-500">Towards</td>
                <td className="py-1 text-right font-medium">{p.stage?.name ?? "Construction payment"}</td>
              </tr>
              <tr>
                <td className="py-1 text-gray-500">Mode</td>
                <td className="py-1 text-right font-medium">
                  {payModeLabel(p.mode)}
                  {p.reference ? ` (${p.reference})` : ""}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex justify-end border-t pt-8 text-sm">
          <div className="text-center">
            <div className="w-40 border-t border-gray-400 pt-1 text-gray-500">For {company}</div>
          </div>
        </div>
      </div>
    </main>
  );
}
