CREATE TABLE `wellness_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('user','assistant','system') NOT NULL,
	`content` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `wellness_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wellness_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(120) NOT NULL DEFAULT 'Untitled session',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `wellness_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `wellness_messages_session_created_idx` ON `wellness_messages` (`sessionId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `wellness_messages_user_session_idx` ON `wellness_messages` (`userId`,`sessionId`);--> statement-breakpoint
CREATE INDEX `wellness_sessions_user_updated_idx` ON `wellness_sessions` (`userId`,`updatedAt`);