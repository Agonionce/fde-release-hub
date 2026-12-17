CREATE TABLE `branches` (
	`id` text PRIMARY KEY NOT NULL,
	`repo_id` text NOT NULL,
	`repo_name` text NOT NULL,
	`name` text NOT NULL,
	`base_branch` text NOT NULL,
	`head_sha` text NOT NULL,
	`author` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`repo_id`) REFERENCES `repositories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `branches_repoId_name_unique` ON `branches` (`repo_id`,`name`);--> statement-breakpoint
CREATE TABLE `businesses` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`im_config` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `businesses_key_unique` ON `businesses` (`key`);--> statement-breakpoint
CREATE TABLE `git_events` (
	`id` text PRIMARY KEY NOT NULL,
	`business_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`repo_name` text NOT NULL,
	`event_type` text NOT NULL,
	`summary` text NOT NULL,
	`actor` text NOT NULL,
	`requirement_keys` text NOT NULL,
	`status_before` text,
	`status_after` text,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`repo_id`) REFERENCES `repositories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `events_business_time` ON `git_events` (`business_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `merge_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`external_mr_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`repo_name` text NOT NULL,
	`title` text NOT NULL,
	`source_branch` text NOT NULL,
	`target_branch` text NOT NULL,
	`state` text NOT NULL,
	`is_draft` integer NOT NULL,
	`ci_status` text NOT NULL,
	`review_status` text NOT NULL,
	`labels` text NOT NULL,
	`author` text NOT NULL,
	`merge_commit_sha` text,
	`is_back_merge` integer NOT NULL,
	`merged_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`repo_id`) REFERENCES `repositories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merge_requests_repoId_externalMrId_unique` ON `merge_requests` (`repo_id`,`external_mr_id`);--> statement-breakpoint
CREATE TABLE `im_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`business_id` text NOT NULL,
	`business_name` text NOT NULL,
	`provider` text NOT NULL,
	`target_name` text NOT NULL,
	`webhook_url` text,
	`trigger_event` text NOT NULL,
	`requirement_keys` text NOT NULL,
	`release_version` text,
	`card` text NOT NULL,
	`delivery_mode` text NOT NULL,
	`sent_at` text NOT NULL,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notifications_business_time` ON `im_notifications` (`business_id`,`sent_at`);--> statement-breakpoint
CREATE TABLE `release_merge_requests` (
	`release_id` text NOT NULL,
	`mr_id` text NOT NULL,
	PRIMARY KEY(`release_id`, `mr_id`),
	FOREIGN KEY (`release_id`) REFERENCES `releases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mr_id`) REFERENCES `merge_requests`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `release_tracks` (
	`release_id` text NOT NULL,
	`track_id` text NOT NULL,
	`merge_request_title` text,
	`source_branch` text,
	PRIMARY KEY(`release_id`, `track_id`),
	FOREIGN KEY (`release_id`) REFERENCES `releases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `requirement_repo_tracks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `track_releases` ON `release_tracks` (`track_id`);--> statement-breakpoint
CREATE TABLE `releases` (
	`id` text PRIMARY KEY NOT NULL,
	`business_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`repo_name` text NOT NULL,
	`version` text NOT NULL,
	`release_type` text NOT NULL,
	`status` text NOT NULL,
	`branch_name` text,
	`tag_name` text,
	`commit_sha` text NOT NULL,
	`notes` text NOT NULL,
	`merged_to_stable` integer NOT NULL,
	`back_merged_to_trunk` integer NOT NULL,
	`rolled_back_to_version` text,
	`rollback_reason` text,
	`created_at` text NOT NULL,
	`published_at` text,
	`rolled_back_at` text,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`repo_id`) REFERENCES `repositories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `releases_business` ON `releases` (`business_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `releases_repoId_version_unique` ON `releases` (`repo_id`,`version`);--> statement-breakpoint
CREATE TABLE `repositories` (
	`id` text PRIMARY KEY NOT NULL,
	`business_id` text NOT NULL,
	`name` text NOT NULL,
	`platform` text NOT NULL,
	`repo_url` text NOT NULL,
	`workflow_mode` text NOT NULL,
	`workflow_config` text NOT NULL,
	`needs_back_merge` integer NOT NULL,
	`last_back_merged_at` text,
	`latest_published_version` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repositories_businessId_name_unique` ON `repositories` (`business_id`,`name`);--> statement-breakpoint
CREATE TABLE `requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`business_id` text NOT NULL,
	`key` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`owner` text NOT NULL,
	`priority` text NOT NULL,
	`status` text NOT NULL,
	`has_rollback_alert` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `requirements_key_unique` ON `requirements` (`key`);--> statement-breakpoint
CREATE INDEX `requirements_business_status` ON `requirements` (`business_id`,`status`);--> statement-breakpoint
CREATE TABLE `track_branches` (
	`track_id` text NOT NULL,
	`branch_id` text NOT NULL,
	PRIMARY KEY(`track_id`, `branch_id`),
	FOREIGN KEY (`track_id`) REFERENCES `requirement_repo_tracks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `track_merge_requests` (
	`track_id` text NOT NULL,
	`mr_id` text NOT NULL,
	PRIMARY KEY(`track_id`, `mr_id`),
	FOREIGN KEY (`track_id`) REFERENCES `requirement_repo_tracks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mr_id`) REFERENCES `merge_requests`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mr_tracks` ON `track_merge_requests` (`mr_id`);--> statement-breakpoint
CREATE TABLE `requirement_repo_tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`requirement_id` text NOT NULL,
	`repo_id` text NOT NULL,
	`status` text NOT NULL,
	`active_branch` text,
	`latest_mr_id` text,
	`published_release_id` text,
	`candidate_version` text,
	`rollback_info` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`requirement_id`) REFERENCES `requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`repo_id`) REFERENCES `repositories`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`latest_mr_id`) REFERENCES `merge_requests`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`published_release_id`) REFERENCES `releases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tracks_repo_status` ON `requirement_repo_tracks` (`repo_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `requirement_repo_tracks_requirementId_repoId_unique` ON `requirement_repo_tracks` (`requirement_id`,`repo_id`);