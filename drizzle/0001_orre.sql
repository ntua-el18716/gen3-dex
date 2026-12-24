CREATE TABLE `shadow_battle` (
	`shadow_id` integer NOT NULL,
	`battle` integer NOT NULL,
	`trainer_class` text NOT NULL,
	`trainer_name` text NOT NULL,
	`held_item_id` integer,
	`move1_id` integer NOT NULL,
	`move2_id` integer NOT NULL,
	`move3_id` integer NOT NULL,
	`move4_id` integer NOT NULL,
	PRIMARY KEY(`shadow_id`, `battle`),
	FOREIGN KEY (`shadow_id`) REFERENCES `shadow_pokemon`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`held_item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move1_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move2_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move3_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move4_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shadow_pokemon` (
	`id` integer PRIMARY KEY NOT NULL,
	`game` text NOT NULL,
	`pokemon_id` integer NOT NULL,
	`level` integer NOT NULL,
	`battle_level` integer,
	`heart_gauge` integer NOT NULL,
	`catch_rate` integer NOT NULL,
	`shadow_moves` text NOT NULL,
	`places` text NOT NULL,
	FOREIGN KEY (`pokemon_id`) REFERENCES `pokemon`(`id`) ON UPDATE no action ON DELETE no action
);
