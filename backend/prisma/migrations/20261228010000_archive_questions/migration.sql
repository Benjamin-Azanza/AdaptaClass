-- Replaced or deleted questions are kept so the answers of students survive.
ALTER TABLE "questions" ADD COLUMN "archivada" BOOLEAN NOT NULL DEFAULT false;
