-- AlterTable
ALTER TABLE "DailyUpdate" ADD COLUMN     "sharedAt" TIMESTAMP(3),
ADD COLUMN     "sharedWithOwner" BOOLEAN NOT NULL DEFAULT false;
