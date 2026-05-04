CREATE TABLE `auditLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`action` varchar(64) NOT NULL,
	`entityType` varchar(64) NOT NULL,
	`entityId` int NOT NULL,
	`userId` int NOT NULL,
	`oldValue` text,
	`newValue` text,
	`details` text,
	`ipAddress` varchar(45),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `auditLogs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `blockedIps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ipAddress` varchar(45) NOT NULL,
	`reason` varchar(255) NOT NULL,
	`severity` enum('low','medium','high','critical') NOT NULL,
	`blockedAt` timestamp NOT NULL DEFAULT (now()),
	`unblockedAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`incidentId` int,
	`blockedBy` int NOT NULL,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `blockedIps_id` PRIMARY KEY(`id`),
	CONSTRAINT `blockedIps_ipAddress_unique` UNIQUE(`ipAddress`)
);
--> statement-breakpoint
CREATE TABLE `escalationPolicies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`enabled` boolean NOT NULL DEFAULT true,
	`conditions` text NOT NULL,
	`escalationLevels` text NOT NULL,
	`createdBy` int NOT NULL,
	`updatedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `escalationPolicies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `incidents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`timestamp` timestamp NOT NULL DEFAULT (now()),
	`sourceIp` varchar(45) NOT NULL,
	`destinationIp` varchar(45),
	`eventType` text NOT NULL,
	`rawLog` text NOT NULL,
	`mlClass` varchar(64) NOT NULL,
	`severity` enum('low','medium','high','critical') NOT NULL,
	`confidence` decimal(5,4) NOT NULL,
	`status` enum('new','investigating','resolved','false_positive') NOT NULL DEFAULT 'new',
	`analystNotes` text,
	`responseActions` text,
	`isBlocked` boolean NOT NULL DEFAULT false,
	`escalationLevel` int NOT NULL DEFAULT 0,
	`escalatedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`createdBy` int,
	`updatedBy` int,
	CONSTRAINT `incidents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notificationTemplates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`notificationType` varchar(64) NOT NULL,
	`language` varchar(10) NOT NULL,
	`subject` varchar(255) NOT NULL,
	`bodyTemplate` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `notificationTemplates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`recipientId` int NOT NULL,
	`incidentId` int NOT NULL,
	`notificationType` varchar(64) NOT NULL,
	`channel` varchar(64) NOT NULL,
	`subject` varchar(255),
	`content` text,
	`status` enum('pending','sent','failed','read') NOT NULL DEFAULT 'pending',
	`sentAt` timestamp,
	`readAt` timestamp,
	`failureReason` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `playbookActions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`playbookId` int NOT NULL,
	`sequence` int NOT NULL,
	`actionType` varchar(64) NOT NULL,
	`actionParams` text,
	`description` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `playbookActions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `responseActionLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`incidentId` int NOT NULL,
	`ruleId` int,
	`playbookId` int,
	`actionType` varchar(64) NOT NULL,
	`actionStatus` enum('pending','executing','success','failed') NOT NULL DEFAULT 'pending',
	`actionParams` text,
	`result` text,
	`errorMessage` text,
	`executedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `responseActionLogs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `responsePlaybooks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`incidentType` varchar(64) NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	`createdBy` int NOT NULL,
	`updatedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `responsePlaybooks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `responseRules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`enabled` boolean NOT NULL DEFAULT true,
	`conditions` text NOT NULL,
	`actions` text NOT NULL,
	`priority` int NOT NULL DEFAULT 0,
	`createdBy` int NOT NULL,
	`updatedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `responseRules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `userNotificationPreferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`emailNotifications` boolean NOT NULL DEFAULT true,
	`inAppNotifications` boolean NOT NULL DEFAULT true,
	`notifyOnCritical` boolean NOT NULL DEFAULT true,
	`notifyOnHigh` boolean NOT NULL DEFAULT true,
	`notifyOnMedium` boolean NOT NULL DEFAULT false,
	`notifyOnStatusChange` boolean NOT NULL DEFAULT true,
	`notifyOnEscalation` boolean NOT NULL DEFAULT true,
	`quietHoursEnabled` boolean NOT NULL DEFAULT false,
	`quietHoursStart` varchar(5),
	`quietHoursEnd` varchar(5),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `userNotificationPreferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `userNotificationPreferences_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','analyst') NOT NULL DEFAULT 'analyst';--> statement-breakpoint
ALTER TABLE `users` ADD `language` varchar(10) DEFAULT 'en' NOT NULL;