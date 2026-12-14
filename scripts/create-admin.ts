/**
 * Create the first admin login on a fresh (production) database.
 *   npm run create-admin -- "Your Name" 98XXXXXXXX "a-strong-password"
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const [name, phoneRaw, password] = process.argv.slice(2);
if (!name || !phoneRaw || !password) {
  console.error('Usage: npm run create-admin -- "Name" 98XXXXXXXX "password"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Use a password of at least 8 characters for the admin.");
  process.exit(1);
}
const phone = phoneRaw.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
const prisma = new PrismaClient();

(async () => {
  const exists = await prisma.user.findUnique({ where: { phone } });
  if (exists) {
    console.error("A user with this phone already exists.");
    process.exit(1);
  }
  const u = await prisma.user.create({ data: { name, phone, role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) } });
  await prisma.auditLog.create({ data: { action: "create", entity: "user", entityId: u.id, after: { name, phone, role: "ADMIN" } } });
  console.log(`Admin ${name} (${phone}) created.`);
  await prisma.$disconnect();
})();
