-- Propinas de Rider: solo se persisten después de un Checkout de Stripe confirmado por webhook.
ALTER TABLE `orders` ADD COLUMN `tipCents` int NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `orders` ADD COLUMN `tipGivenAt` timestamp NULL;
