-- Customer stores the canonical order identity returned by API Core.
-- Historical records use the reserved 900000000000+local-PK range; API Core allocates below 900000000000.
ALTER TABLE `orders` ADD COLUMN `orderNumber` varchar(12) NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `pickupShortCode` varchar(3) NULL;
--> statement-breakpoint
UPDATE `orders` SET `orderNumber` = LPAD(CAST(900000000000 + `id` AS CHAR), 12, '0');
--> statement-breakpoint
UPDATE `orders` SET `pickupShortCode` = RIGHT(`orderNumber`, 3);
--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `orderNumber` varchar(12) NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `pickupShortCode` varchar(3) NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `order_number_unique` UNIQUE (`orderNumber`);
