CREATE TABLE `client_error_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`category` varchar(48) NOT NULL,
	`route` varchar(180) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `client_error_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `client_error_events_category_created_idx` ON `client_error_events` (`category`,`createdAt`);