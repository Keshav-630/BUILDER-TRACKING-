import { requireUser, STAFF } from "@/lib/auth";
import { BottomNav } from "@/components/nav";
import { OfflineQueueBanner } from "@/components/offline";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser(STAFF);
  return (
    <div className="min-h-dvh">
      <OfflineQueueBanner />
      {children}
      <BottomNav role={u.role} />
    </div>
  );
}
