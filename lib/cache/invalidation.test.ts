import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  invalidateInMemoryVersionCache: vi.fn(),
  syncToExploreRedis: vi.fn(),
  removeFromExploreRedis: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/app/actions/marketplace/search", () => ({
  invalidateInMemoryVersionCache: mocks.invalidateInMemoryVersionCache,
}))

vi.mock("@/lib/redis-sync", () => ({
  syncToExploreRedis: mocks.syncToExploreRedis,
  removeFromExploreRedis: mocks.removeFromExploreRedis,
}))

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
  revalidatePath: mocks.revalidatePath,
}))

import { invalidateProductCache } from "./invalidation"

describe("invalidateProductCache", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("purges marketplace RAM cache for silent stock updates without syncing Redis", async () => {
    await invalidateProductCache("product-1", "partner-1", "update", { silent: true })

    expect(mocks.invalidateInMemoryVersionCache).toHaveBeenCalledOnce()
    expect(mocks.syncToExploreRedis).not.toHaveBeenCalled()
    expect(mocks.removeFromExploreRedis).not.toHaveBeenCalled()
  })
})
