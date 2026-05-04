ALTER TABLE `incidents` ADD `userMlClass` varchar(64);--> statement-breakpoint
ALTER TABLE `incidents` ADD `labeledAt` timestamp;--> statement-breakpoint
ALTER TABLE `incidents` ADD `labeledBy` int;--> statement-breakpoint
ALTER TABLE `incidents` ADD `labelExportedAt` timestamp;