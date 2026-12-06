import { describe, expect, it } from "vitest"
import {
  getOutboundShipments,
  isCarrierBoundForLocalDelivery,
  isCarrierOrder,
} from "./carrier-status"

describe("carrier-status helpers", () => {
  it("ignores reverse-logistics shipments", () => {
    const order = {
      order_shipments: [
        { id: "return-1", kind: "return", status: "released" },
      ],
    }
    expect(getOutboundShipments(order)).toEqual([])
    expect(isCarrierOrder(order)).toBe(false)
    expect(isCarrierBoundForLocalDelivery(order)).toBe(false)
  })

  it("treats an active outbound label as carrier-bound", () => {
    const order = {
      order_shipments: [{ id: "label-1", kind: "outbound", status: "posted" }],
    }
    expect(isCarrierOrder(order)).toBe(true)
    expect(isCarrierBoundForLocalDelivery(order)).toBe(true)
  })

  it("keeps cancelled/failed labels visible as carrier orders", () => {
    const order = {
      order_shipments: [{ id: "label-1", kind: "outbound", status: "cancelled" }],
    }
    expect(isCarrierOrder(order)).toBe(true)
    // A stale cancelled label must not block a new local delivery forever.
    expect(isCarrierBoundForLocalDelivery(order)).toBe(false)
  })

  it("keeps a carrier breakdown without a generated label blocked", () => {
    const order = { delivery_breakdown: { source: "superfrete" } }
    expect(isCarrierOrder(order)).toBe(true)
    expect(isCarrierBoundForLocalDelivery(order)).toBe(true)
  })

  it("does not mark own-delivery orders as carrier orders", () => {
    const order = { delivery_breakdown: { source: "delivery" }, order_shipments: [] }
    expect(isCarrierOrder(order)).toBe(false)
    expect(isCarrierBoundForLocalDelivery(order)).toBe(false)
  })
})
