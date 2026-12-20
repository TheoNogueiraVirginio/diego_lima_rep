CREATE TABLE IF NOT EXISTS `Season` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `Season_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `EnrollmentSeason` (
    `id` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `seasonId` VARCHAR(191) NOT NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `leftAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `EnrollmentSeason_seasonId_idx`(`seasonId`),
    UNIQUE INDEX `EnrollmentSeason_enrollmentId_seasonId_key`(`enrollmentId`, `seasonId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `PaymentAttempt` (
    `id` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `emailHash` VARCHAR(191) NOT NULL,
    `cpfHash` VARCHAR(191) NOT NULL,
    `modality` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `paymentMethod` VARCHAR(191) NOT NULL,
    `installments` INTEGER NULL,
    `paymentMethodId` VARCHAR(191) NULL,
    `issuerId` VARCHAR(191) NULL,
    `idempotencyKey` VARCHAR(191) NOT NULL,
    `externalReference` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PROCESSING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `approvedAt` DATETIME(3) NULL,
    UNIQUE INDEX `PaymentAttempt_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `PaymentAttempt_externalReference_key`(`externalReference`),
    UNIQUE INDEX `PaymentAttempt_paymentId_key`(`paymentId`),
    INDEX `PaymentAttempt_enrollmentId_idx`(`enrollmentId`),
    INDEX `PaymentAttempt_emailHash_idx`(`emailHash`),
    INDEX `PaymentAttempt_cpfHash_idx`(`cpfHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
