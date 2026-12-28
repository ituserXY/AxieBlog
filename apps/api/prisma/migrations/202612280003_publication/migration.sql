-- CreateTable
CREATE TABLE "posts" (
    "id" UUID NOT NULL,
    "noteId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "live" BOOLEAN NOT NULL DEFAULT true,
    "generation" INTEGER NOT NULL DEFAULT 1,
    "sourceRevision" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "tags" TEXT[],
    "pinned" BOOLEAN NOT NULL,
    "body" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_images" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "public_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "posts_noteId_key" ON "posts"("noteId");

-- CreateIndex
CREATE UNIQUE INDEX "posts_slug_key" ON "posts"("slug");

-- CreateIndex
CREATE INDEX "posts_live_publishedAt_idx" ON "posts"("live", "publishedAt");

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_images" ADD CONSTRAINT "public_images_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
