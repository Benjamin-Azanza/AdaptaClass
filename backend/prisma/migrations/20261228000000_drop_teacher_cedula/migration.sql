-- Teacher accounts are no longer created from the app, and nothing reads this column.
DROP INDEX "teachers_cedula_key";
ALTER TABLE "teachers" DROP COLUMN "cedula";
