CREATE TABLE `orre_trainer` (
	`id` integer PRIMARY KEY NOT NULL,
	`game` text NOT NULL,
	`section` text NOT NULL,
	`battle` integer NOT NULL,
	`variant` text,
	`trainer_class` text NOT NULL,
	`trainer_name` text NOT NULL,
	`place` text,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `orre_trainer_mon` (
	`trainer_id` integer NOT NULL,
	`slot` integer NOT NULL,
	`pokemon_id` integer NOT NULL,
	`level` integer NOT NULL,
	`held_item_id` integer,
	`move1_id` integer NOT NULL,
	`move2_id` integer,
	`move3_id` integer,
	`move4_id` integer,
	`shadow_id` integer,
	PRIMARY KEY(`trainer_id`, `slot`),
	FOREIGN KEY (`trainer_id`) REFERENCES `orre_trainer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pokemon_id`) REFERENCES `pokemon`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`held_item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move1_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move2_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move3_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`move4_id`) REFERENCES `move`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`shadow_id`) REFERENCES `shadow_pokemon`(`id`) ON UPDATE no action ON DELETE no action
);
