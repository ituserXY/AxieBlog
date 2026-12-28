-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "mini" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "wechat_bindings" (
    "userId" UUID NOT NULL,
    "identity" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wechat_bindings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "wechat_challenges" (
    "userId" UUID NOT NULL,
    "digest" TEXT NOT NULL,
    "expires" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wechat_challenges_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "wechat_bindings_identity_key" ON "wechat_bindings"("identity");

-- CreateIndex
CREATE UNIQUE INDEX "wechat_challenges_digest_key" ON "wechat_challenges"("digest");

-- AddForeignKey
ALTER TABLE "wechat_bindings" ADD CONSTRAINT "wechat_bindings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wechat_challenges" ADD CONSTRAINT "wechat_challenges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
