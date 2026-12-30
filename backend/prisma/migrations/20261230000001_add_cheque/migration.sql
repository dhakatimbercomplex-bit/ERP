-- CreateTable
CREATE TABLE "Cheque" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "chequeNumber" TEXT NOT NULL,
    "chequeDate" DATETIME(3) NOT NULL,
    "amount" REAL NOT NULL DEFAULT 0,
    "payee" TEXT NOT NULL DEFAULT '',
    "chequeType" TEXT NOT NULL DEFAULT 'Payment',
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "bankAccountName" TEXT,
    "bankName" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "dueDate" DATETIME(3),
    "branchId" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME(3) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Cheque_chequeNumber_chequeDate_key" ON "Cheque"("chequeNumber", "chequeDate");
