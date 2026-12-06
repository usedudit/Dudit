import { describe, expect, it } from "vitest"
import {
    calculateDistance,
    enrichMarketplaceDistance,
    estimateAverageDeliveryTime,
    estimateDeliveryFeeLabel,
    estimateDeliveryTime,
    estimateDeliveryTimeRange,
} from "./location.service"

describe("location.service delivery estimates for short / zero distance", () => {
    it("estimates delivery time even when distanceKm is 0 (same block / few meters)", () => {
        expect(estimateDeliveryTime(0)).toBe(10)
        expect(estimateDeliveryTimeRange(0)).toBe("20-30 min")
        expect(estimateAverageDeliveryTime(0)).toBe("25 min")
    })

    it("returns null for negative or missing distance", () => {
        expect(estimateDeliveryTime(-1)).toBeNull()
        expect(estimateDeliveryTime(null)).toBeNull()
        expect(estimateDeliveryTimeRange(-0.1)).toBeNull()
        expect(estimateDeliveryTimeRange(undefined)).toBeNull()
        expect(estimateAverageDeliveryTime(-1)).toBeNull()
        expect(estimateAverageDeliveryTime(null)).toBeNull()
    })

    it("calculates exact fee when distanceKm is 0", () => {
        expect(
            estimateDeliveryFeeLabel({
                distanceKm: 0,
                baseFee: 5,
                includedKm: 2,
                extraKmPrice: 2,
                maxDeliveryKm: 10,
                isDeliveryEnabled: true,
                deliveryPayer: "customer",
            }),
        ).toBe("Entrega R$ 5,00")
    })

    it("enriches items a few meters away with both delivery time and exact fee", () => {
        const userPoint = { lat: -23.5505, lng: -46.6333 }
        const storePoint = { lat: -23.55052, lng: -46.63331 } // ~2.5 meters away -> 0.0 km

        const [enriched] = enrichMarketplaceDistance(
            [
                {
                    id: "prod-1",
                    partners: {
                        latitude: storePoint.lat,
                        longitude: storePoint.lng,
                        delivery_settings: {
                            base_fee: 5,
                            included_km: 2,
                            extra_km_price: 2,
                            max_delivery_km: 10,
                            is_delivery_enabled: true,
                            delivery_payer: "customer",
                        },
                    },
                },
            ],
            userPoint,
        )

        expect(enriched.partners.distance_km).toBe(0)
        expect(enriched.partners.delivery_time_formatted).toBe("20-30 min")
        expect(enriched.partners.delivery_fee_formatted).toBe("Entrega R$ 5,00")
    })

    it("handles numeric string coordinates in calculateDistance", () => {
        const dist = calculateDistance(
            { lat: "-23.5505" as unknown as number, lng: "-46.6333" as unknown as number },
            { lat: "-23.5605" as unknown as number, lng: "-46.6333" as unknown as number },
        )
        expect(dist).toBeGreaterThan(1)
        expect(dist).toBeLessThan(1.2)
    })
})
