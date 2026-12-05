import { ERPPageHeader } from "@/components/erp/page-header-state"
import ProductsPage from "@/components/erp/product/ProductsPage"
import { getERPProductsPageAction } from "@/app/actions/erp/products"
import { FadeIn } from "@/components/animations/FadeIn"
import { AccessDenied } from "@/components/erp/access-denied"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { traceRequestPhase } from "@/lib/observability/request-trace"

export const dynamic = "force-dynamic"

export default async function ProductsPageServer() {
    const pageStartedAt = performance.now()
    const contextStartedAt = performance.now()
    const context = await getErpRequestContext()
    await traceRequestPhase("erp.products.context", contextStartedAt, { resolved: Boolean(context) })
    if (!context) {
        await traceRequestPhase("erp.products.total", pageStartedAt, { authorized: false })
        return <AccessDenied />
    }
    const partnerId = context.partnerId
    const activeStoreId = context.activeStoreId || null

    const dataStartedAt = performance.now()
    const page = await getERPProductsPageAction(partnerId, { cursor: null, limit: 100, storeId: activeStoreId || undefined, filters: { includeArchived: true } })
    await traceRequestPhase("erp.products.page_data", dataStartedAt, {
        success: page.success,
        resultCount: page.success ? page.items.length : 0,
        hasMore: page.success ? page.hasMore : false,
    })
    if (!page.success) {
        await traceRequestPhase("erp.products.total", pageStartedAt, { authorized: true, success: false })
        throw new Error(page.error || "Erro ao carregar produtos.")
    }

    await traceRequestPhase("erp.products.total", pageStartedAt, {
        authorized: true,
        success: true,
        resultCount: page.items.length,
    })

    return (
        <>
            <ERPPageHeader title="Produtos" />
            <FadeIn className="p-4">
                <ProductsPage
                    products={page.items}
                    initialNextCursor={page.nextCursor}
                    initialHasMore={page.hasMore}
                    partnerId={partnerId}
                    suppliers={[]}
                />
            </FadeIn>
        </>
    )
}

