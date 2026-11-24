-- Record coordinate provenance and enforce short retention for Google-derived delivery points.
ALTER TABLE `users` ADD COLUMN `deliveryCoordinateSource` varchar(32) NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `deliveryCoordinateExpiresAt` timestamp NULL;
