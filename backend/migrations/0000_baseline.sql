-- IF NOT EXISTS was added by hand: databases created with the old schema.sql
-- already have this table, and this lets the baseline apply to them safely.
-- It does NOT change an existing table.
CREATE TABLE IF NOT EXISTS `students` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`course` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `students_email_unique` ON `students` (`email`);