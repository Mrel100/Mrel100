CREATE TABLE `daily_checkins` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`checkinDate` varchar(10) NOT NULL,
	`mood` int NOT NULL,
	`stress` int NOT NULL,
	`trigger` text,
	`gratitude` text,
	`win` text,
	`intention` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `daily_checkins_id` PRIMARY KEY(`id`),
	CONSTRAINT `daily_checkins_user_date_idx` UNIQUE(`userId`,`checkinDate`)
);
--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(140) NOT NULL,
	`content` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `journal_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `peace_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(140) NOT NULL,
	`situation` text,
	`plan` text NOT NULL,
	`status` enum('draft','active','complete') NOT NULL DEFAULT 'active',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `peace_plans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `resource_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('exercise','article','program','support') NOT NULL,
	`title` varchar(160) NOT NULL,
	`description` text NOT NULL,
	`actionLabel` varchar(64) NOT NULL DEFAULT 'Explore',
	`actionUrl` varchar(500),
	`published` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `resource_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wellness_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`onboardingComplete` boolean NOT NULL DEFAULT false,
	`supportNeed` varchar(64),
	`responseTone` varchar(32) NOT NULL DEFAULT 'balanced',
	`responseGoal` varchar(32) NOT NULL DEFAULT 'reflect',
	`spiritualPrinciples` boolean NOT NULL DEFAULT false,
	`personalGoals` text,
	`consentAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wellness_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `wellness_profiles_user_idx` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `wellness_sessions` ADD `mode` varchar(48) DEFAULT 'decompress' NOT NULL;--> statement-breakpoint
CREATE INDEX `daily_checkins_user_created_idx` ON `daily_checkins` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `journal_entries_user_updated_idx` ON `journal_entries` (`userId`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `peace_plans_user_updated_idx` ON `peace_plans` (`userId`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `resource_items_published_kind_idx` ON `resource_items` (`published`,`kind`);