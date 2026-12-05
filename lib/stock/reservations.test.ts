import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  invalidateInMemoryVersionCache: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock("@/app/actions/marketplace/search", () => ({
  invalidateInMemoryVersionCache: mocks.invalidateInMemoryVersionCache,
}))

vi.mock("@/lib/monitoring/sentry", () => ({
  captureError: vi.fn(),
}))

import { reserveOrderInventory } from "./reservations"

describe("stock reservation cache invalidation", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.rpc.mockResolvedValue({ data: { success: true }, error: null })
  })

  it("clears cached marketplace stock after a successful reservation", async () => {
    await reserveOrderInventory({
      client: { rpc: mocks.rpc },
      partnerId: "partner-1",
      orderId: "order-1",
      items: [{ product_id: "product-1", quantity: 1 }],
    })

    expect(mocks.rpc).toHaveBeenCalledOnce()
    expect(mocks.invalidateInMemoryVersionCache).toHaveBeenCalledOnce()
  })
})
