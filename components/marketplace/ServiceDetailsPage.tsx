"use client"

import { useState, useMemo, useCallback, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "framer-motion"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSupabase } from "@/providers/supabase-provider"
import {
    StarIcon,
    ChevronRightIcon,
    ChevronLeftIcon,
    ChevronDownIcon,
    CheckCircleIcon,
    ClockIcon,
    CalendarIcon,
    CheckIcon,
    ShareIcon,
    HeartIcon,
    XIcon,
    TruckIcon,
    ArrowLeftRightIcon,
    PlusIcon,
    TagIcon,
    WhatsappIcon,
    StoreIcon,
    MapPinIcon,
    FileTextIcon,
    FlagIcon,
    ShieldIcon,
} from "@/lib/icons"
import { MarketplaceHeader } from "./MarketplaceHeader"
import { recordUserInterest } from "@/lib/marketplace/user-interests"
import { useFavorites } from "@/providers/favorites-provider"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { filterUnflaggedImages } from "@/lib/utils/product-display-images"
import { isStoreOpen } from "@/lib/utils/opening-hours"
import { checkCanUserBuyFromStoreAction } from "@/app/actions/marketplace/cart-extensions"
import { InfoCard } from "@/components/reusable/InfoCard"
import { Button, Input, FormSection, IconPlaceholder, DefaultModal, Spinner, RadioButton, Badge, ListItem, CepInput, Separator } from "@/components/reusable"
import { AddressFormModal } from "@/components/reusable/AddressFormModal"
import { formatCurrency } from "@/lib/utils"
import { getBillingUnitSuffix } from "@/lib/utils/formatters"
import { ShareModal } from "./ShareModal"
import { AddToCollectionModal } from "./AddToCollectionModal"
import { RequestQuoteModal } from "./RequestQuoteModal"
import { ReportModal } from "./ReportModal"
import { sanitizeRichText } from "@/lib/security/rich-text-sanitizer"
import { ReviewsSection } from "./ReviewsSection"
import { UserProfileImage, getAvatarColor, getBannerUrlByColor } from "@/lib/utils/UserProfileImage"
import { getDefaultBannerSeeded } from "@/lib/utils/banner"
import { useNotification } from "@/hooks/use-notification"
import { useModalLayer } from "@/lib/modal-stack"
import { getPublicAvailableTimeSlots } from "@/app/actions/marketplace/services"
import {
    prepareServiceBookingCheckoutAction,
    addServiceBookingToCartAction,
    getGiftItemDetailsAction,
} from "@/app/actions/marketplace/cart-extensions"
import { invalidateCartCache } from "@/hooks/use-cart"
import { getPartnerDeliveryConfigAction, checkServiceAttendanceAction } from "@/app/actions/shared/delivery"
import { estimateAverageDeliveryTime } from "@/lib/services/location.service"
import { getAddressesAction, createAddressAction, updateAddressAction } from "@/app/actions/shared/addresses"
import { notifyAddressUpdated, useAddressSync, DUDIT_ACTIVE_ADDRESS_STORAGE_KEY } from "@/lib/utils/address-sync"
import { computeOrderPreparationEstimate } from "@/lib/utils/order-preparation"
import { normalizeOpeningHours } from "@/lib/utils/opening-hours"
import { VendorPaymentMethodsModal } from "./VendorPaymentMethodsModal"
import { extractSpecifications } from "@/lib/utils/specifications"
import { toCanonicalPaymentType } from "@/lib/payments/payment-method"
import { StorePoliciesModal } from "./StorePoliciesModal"
import { getStoreUrl, getServiceUrl, formatCityStateSlug } from "@/lib/utils/url-generator"
import { createSlug, createCategorySlug } from "@/lib/utils/slugify"
import { normalizeBusinessInfo } from "@/lib/business-info"

import { listActivePromotionsForMarketplaceAction } from "@/app/actions/shared/promotions"
import { computeItemDisplayPrice } from "@/lib/services/pricing-engine"
import { SponsoredAdDetailSlot } from "@/components/marketplace/ads/SponsoredAdsSlot"
import type { SponsoredAd } from "@/lib/ads/types"

// ─── Types ─────────────────────────────────────────────────────────────────

interface ServiceDetailsPageClientProps {
    service: any
    staff: Array<{ id: string; name: string; isOwner: boolean }>
    reviews: any[]
    currentUserId?: string | null
    userProfile?: any
    cartCount?: number
    sponsoredAd?: SponsoredAd | null
    quotesViaDudit?: boolean
    appointmentsViaDudit?: boolean
    /** Orçamento liberado agora (feature + cota mensal do plano). */
    quotesOpen?: boolean
    /** Agendamento liberado agora (feature + cota mensal do plano). */
    appointmentsOpen?: boolean
    /** Checkout pela Dudit liberado agora (fluxo + cota mensal de pedidos). */
    checkoutOpen?: boolean
    whatsappPhone?: string | null
    /** Fluxo configurado pelo vendedor (whatsapp ou dudit). */
    orderFlow?: "whatsapp" | "dudit"
}

type BookingStep = "info" | "schedule" | "confirm"

// ─── Helpers ───────────────────────────────────────────────────────────────

const PLACEHOLDER = "/images/Placeholder.png"

const slideVariants = {
    enter: (dir: number) => ({ x: dir > 0 ? "100%" : "-100%", opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? "-100%" : "100%", opacity: 0 }),
}

function StarRow({ rating, size = 14 }: { rating: number; size?: number }) {
    return (
        <div className="flex gap-0.5">
            {[...Array(5)].map((_, i) => (
                <StarIcon key={i} size={size} strokeWidth={0}
                    className={i < Math.round(rating) ? "text-brand-green fill-brand-green" : "text-gray-300 fill-gray-300"} />
            ))}
        </div>
    )
}

function formatDuration(minutes: number) {
    if (minutes < 60) return `${minutes}min`
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m > 0 ? `${h}h ${m}min` : `${h}h`
}

function generateDateRange(startDate: Date, days: number = 7) {
    const dates = []
    const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
    for (let i = 0; i < days; i++) {
        const d = new Date(startDate)
        d.setDate(startDate.getDate() + i)
        dates.push({
            date: d,
            dateStr: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
            num: d.getDate(),
            day: dayNames[d.getDay()],
            month: d.toLocaleDateString("pt-BR", { month: "short" }),
            isToday: i === 0,
        })
    }
    return dates
}

const getReadyDayLabel = (estimate: any) => {
    if (!estimate) return ""
    const now = new Date(estimate.now || Date.now())
    const readyAt = new Date(estimate.readyAt)

    const readyDate = new Date(readyAt.getFullYear(), readyAt.getMonth(), readyAt.getDate())
    const nowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    const diffTime = readyDate.getTime() - nowDate.getTime()
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24))

    if (diffDays === 0) {
        return "hoje"
    } else if (diffDays === 1) {
        return "amanhã"
    } else {
        const weekday = readyAt.toLocaleDateString("pt-BR", { weekday: "long" })
        return weekday.charAt(0).toUpperCase() + weekday.slice(1)
    }
}

// ─── Main Component ────────────────────────────────────────────────────────

export function ServiceDetailsPageClient({
    service,
    staff,
    reviews,
    currentUserId: initialUserId,
    userProfile,
    cartCount,
    sponsoredAd = null,
    quotesViaDudit = false,
    appointmentsViaDudit = false,
    quotesOpen = false,
    appointmentsOpen = false,
    checkoutOpen = false,
    whatsappPhone = null,
    orderFlow,
}: ServiceDetailsPageClientProps) {
    const router = useRouter()
    const { user, supabase } = useSupabase()
    const { success: notifySuccess, error: notifyError } = useNotification()

    const specifications = useMemo(() => extractSpecifications(service), [service])

    const [userId, setUserId] = useState<string | null | undefined>(initialUserId || user?.id)
    const [step, setStep] = useState<BookingStep>("info")
    const [selectedStaffId, setSelectedStaffId] = useState<string>(staff[0]?.id || "")
    const [weekOffset, setWeekOffset] = useState(0)
    const [selectedDate, setSelectedDate] = useState<string>("")
    const [selectedTime, setSelectedTime] = useState<string>("")
    const [availableSlots, setAvailableSlots] = useState<string[]>([])
    const [isLoadingSlots, setIsLoadingSlots] = useState(false)
    const [isBooking, setIsBooking] = useState(false)
    const [showShareModal, setShowShareModal] = useState(false)
    const [showCollectionModal, setShowCollectionModal] = useState(false)
    const [showRequestQuoteModal, setShowRequestQuoteModal] = useState(false)
    const [isMounted, setIsMounted] = useState(false)
    const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false)
    const [activeImgIndex, setActiveImgIndex] = useState(0)
    const [slideDirection, setSlideDirection] = useState<1 | -1>(1)
    const [isLightboxOpen, setIsLightboxOpen] = useState(false)
    const [lightboxActiveImg, setLightboxActiveImg] = useState(0)
    const lightboxJustOpened = useRef(false)
    const touchStartX = useRef(0)
    const galleryContainerRef = useRef<HTMLDivElement>(null)
    const zoomOriginX = useMotionValue(50)
    const zoomOriginY = useMotionValue(50)
    const zoomScale = useMotionValue(1)
    const smoothScale = useSpring(zoomScale, { stiffness: 180, damping: 22 })
    const transformOrigin = useTransform([zoomOriginX, zoomOriginY], ([x, y]) => `${x}% ${y}%`)

    // z-index dinâmico: o viewer de imagens em tela cheia abre acima de tudo que já estava aberto.
    const zIndex = useModalLayer(isLightboxOpen)

    useEffect(() => {
        if (!service?.id) return
        const timer = setTimeout(() => {
            fetch("/api/marketplace/view", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entityType: "servico", entityId: service.id }),
            }).catch(() => { })

            recordUserInterest({
                action: "view",
                entityType: "servico",
                entityId: service.id,
                categoryId: service.marketplace_category_id || null,
                categoryName: service.marketplace_category?.parent?.name || service.marketplace_category?.name || null,
                storeId: service.store_id || partner?.store_id || null,
                partnerId: partner?.partner_id || partner?.id || service.partner_id || null,
                price: Number(service.promotional_price || service.price || 0) || null,
                query: service.name || null,
            })
        }, 500)
        return () => clearTimeout(timer)
    }, [service?.id])

    // Redesign states
    const [cep, setCep] = useState("")
    const [shippingState, setShippingState] = useState<"initial" | "calculated">("initial")
    const [showPaymentMethodsModal, setShowPaymentMethodsModal] = useState(false)
    const [showPaymentModal, setShowPaymentModal] = useState(false)
    const [showResponsibilityModal, setShowResponsibilityModal] = useState(false)
    const [showPoliciesModal, setShowPoliciesModal] = useState(false)
    const [showReportModal, setShowReportModal] = useState(false)
    const [deliveryFee, setDeliveryFee] = useState<number | null>(null)
    const [deliveryError, setDeliveryError] = useState<string | null>(null)
    const [deliveryLoading, setDeliveryLoading] = useState(false)
    const [travelDistanceKm, setTravelDistanceKm] = useState<number | null>(null)
    const [travelOutOfRadius, setTravelOutOfRadius] = useState(false)
    const [travelFeeMode, setTravelFeeMode] = useState<string | null>(null)
    const [travelMaxKm, setTravelMaxKm] = useState<number | null>(null)
    const [calculatedAddress, setCalculatedAddress] = useState<string | null>(null)
    const [expandedAccordion, setExpandedAccordion] = useState<string | null>(null)
    const [deliveryConfig, setDeliveryConfig] = useState<any>(null)
    const { isFavorited: isFav, toggleFavorite: toggleFav } = useFavorites()

    // Address flow states (checkout-like)
    const [userAddresses, setUserAddresses] = useState<any[]>([])
    const [selectedAddressId, setSelectedAddressId] = useState<string>("")
    const selectedAddress = userAddresses.find(a => a.id === selectedAddressId)
    const [showAddressForm, setShowAddressForm] = useState(false)
    const [showAddressModal, setShowAddressModal] = useState(false)
    const [loadingAddresses, setLoadingAddresses] = useState(false)

    const showPrice = service.show_price_in_store !== false

    const partner = useMemo(() => {
        const p = Array.isArray(service.partners) ? service.partners[0] : service.partners
        const store = service?.stores || p?.stores || p?.store
        const address = store?.addresses?.[0] || p?.addresses?.[0] || {}
        const realPartnerId = p?.id || service.partner_id || "1"
        const storeId = store?.id || p?.store_id || service.store_id || realPartnerId
        const storeName = store?.name || p?.name || p?.store_name || "Profissional"
        const isShowcaseActive = (store?.is_showcase_active ?? p?.is_showcase_active ?? true) !== false
        const acceptOrdersWhenClosed = (store?.accept_orders_when_closed ?? p?.accept_orders_when_closed ?? true) !== false
        const timezone = store?.timezone || "America/Sao_Paulo"

        const rawOrderFlow = p?.order_flow
        const orderFlow = (rawOrderFlow === "whatsapp" || rawOrderFlow === "dudit")
            ? rawOrderFlow
            : (normalizeBusinessInfo(p?.business_info).mode === "quick" || normalizeBusinessInfo(p?.business_info).mode === "showcase" ? "whatsapp" : "dudit")

        return {
            isShowcaseActive,
            acceptOrdersWhenClosed,
            timezone,
            id: realPartnerId,
            short_id: store?.short_id || p?.short_id || service.store_short_id || p?.store?.short_id,
            slug: store?.slug || p?.slug,
            partner_id: realPartnerId,
            store_id: storeId,
            name: storeName,
            user_id: p?.user_id,
            phone: store?.phone || store?.whatsapp_phone || p?.phone || whatsappPhone,
            store_name: storeName,
            city: address?.city || store?.city || p?.city || "Brasil",
            state: address?.state || store?.state || p?.state || "BR",
            store_avatar: store?.logo_url || p?.store_image_url || PLACEHOLDER,
            banner_url: store?.banner_url || p?.banner_url || null,
            opening_hours: store?.opening_hours || p?.opening_hours || null,
            rating: store?.rating ?? p?.rating ?? 0,
            paymentMethods: store?.payment_methods || p?.payment_methods || [],
            payment_methods: store?.payment_methods || p?.payment_methods || [],
            addresses: store?.addresses || p?.addresses || [],
            mp_user_id: p?.mp_user_id,
            mp_public_key: p?.mp_public_key,
            mp_accepted_payment_methods: p?.mp_accepted_payment_methods || null,
            vendas_totais: store?.vendas_totais || p?.vendas_totais || 0,
            created_at: store?.created_at || p?.created_at,
            orderFlow,
        }
    }, [service, whatsappPhone])

    const isStoreOpenNow = useMemo(() => {
        return isStoreOpen(partner.opening_hours, undefined, partner.timezone)
    }, [partner.opening_hours, partner.timezone])

    const isClosedAndBlocking = partner.acceptOrdersWhenClosed === false && !isStoreOpenNow

    const [activePromotions, setActivePromotions] = useState<any[]>([])

    useEffect(() => {
        if (!partner?.id) return
        const timer = setTimeout(() => {
            listActivePromotionsForMarketplaceAction(partner.id)
                .then((res) => {
                    if (Array.isArray(res)) setActivePromotions(res)
                })
                .catch((e) => console.error("Error loading promotions:", e))
        }, 800)
        return () => clearTimeout(timer)
    }, [partner?.id])

    const activePromo = useMemo(() => {
        return activePromotions.find((promo) => {
            if (promo.applyScope === "entire_cart") return true
            if (promo.applyScope === "specific_services" && promo.applicableServiceIds?.includes(service.id)) return true
            if (promo.applyScope === "category" && service.category_id && promo.applicableCategoryIds?.includes(service.category_id)) return true
            return false
        })
    }, [activePromotions, service.id, service.category_id])

    const activeGiftPromo = useMemo(() => {
        return activePromotions.find((promo) => {
            if (promo.promotionType !== "gift") return false
            if (promo.applyScope === "entire_cart") return true
            if (promo.applyScope === "specific_services" && promo.applicableServiceIds?.includes(service.id)) return true
            if (promo.applyScope === "category" && service.category_id && promo.applicableCategoryIds?.includes(service.category_id)) return true
            return false
        })
    }, [activePromotions, service.id, service.category_id])

    const [giftDetails, setGiftDetails] = useState<{ name: string; image_url: string | null; isProduct: boolean } | null>(null)

    useEffect(() => {
        if (!activeGiftPromo) {
            setGiftDetails(null)
            return
        }

        const fetchGift = async () => {
            try {
                if (activeGiftPromo.giftProductId) {
                    const result = await getGiftItemDetailsAction({
                        itemId: activeGiftPromo.giftProductId,
                        itemType: "product",
                    })
                    if (result) setGiftDetails(result)
                } else if (activeGiftPromo.giftServiceId) {
                    const result = await getGiftItemDetailsAction({
                        itemId: activeGiftPromo.giftServiceId,
                        itemType: "service",
                    })
                    if (result) setGiftDetails(result)
                }
            } catch (e) {
                console.error("Error loading gift details:", e)
            }
        }

        fetchGift()
    }, [activeGiftPromo, supabase])

    const handleCepChange = useCallback((e: any) => {
        const raw = e.target.value.replace(/\D/g, "").slice(0, 8)
        setCep(raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw)
    }, [])

    const [canBuyState, setCanBuyState] = useState<{ canBuy: boolean; isOwner: boolean; isTeamMember: boolean; reason?: string }>(() => {
        const isOwner = !!(userId && partner?.user_id && userId === partner.user_id)
        return {
            canBuy: !isOwner,
            isOwner,
            isTeamMember: false,
            reason: isOwner ? "Você não pode agendar ou comprar seus próprios serviços." : undefined,
        }
    })

    useEffect(() => {
        if (!partner?.partner_id && !partner?.id && !service?.partner_id) return
        const targetPartnerId = service?.partner_id || partner.partner_id || partner.id
        const targetStoreId = service?.store_id || partner.store_id || partner.id
        checkCanUserBuyFromStoreAction(targetPartnerId, targetStoreId).then(res => {
            setCanBuyState(res)
        })
    }, [userId, partner?.partner_id, partner?.id, partner?.store_id, service?.partner_id, service?.store_id])

    const isProductOwner = !canBuyState.canBuy
    const isTeamMember = canBuyState.isTeamMember

    // Load partner delivery configuration
    useEffect(() => {
        if (!partner.id || isProductOwner) return
        const timer = setTimeout(() => {
            getPartnerDeliveryConfigAction(partner.id).then((res: any) => {
                if (res.success) setDeliveryConfig(res)
            })
        }, 500)
        return () => clearTimeout(timer)
    }, [partner.id, isProductOwner])

    // Load user addresses if logged in
    useEffect(() => {
        if (userId && !isProductOwner) {
            void loadUserAddresses()
        } else {
            setUserAddresses([])
            setSelectedAddressId("")
        }
    }, [userId, isProductOwner])

    useAddressSync(useCallback((updatedId?: string) => {
        loadUserAddresses(updatedId)
    }, [userId]))

    const loadUserAddresses = async (preferredId?: string) => {
        if (!userId) return
        setLoadingAddresses(true)
        try {
            const result = await getAddressesAction(userId, "user")
            if (result.addresses) {
                const list = result.addresses as any[]
                setUserAddresses(list)
                const storedActiveId = typeof window !== "undefined" ? localStorage.getItem(DUDIT_ACTIVE_ADDRESS_STORAGE_KEY) : null
                if (preferredId && list.some((a: any) => a.id === preferredId)) {
                    setSelectedAddressId(preferredId)
                } else if (storedActiveId && list.some((a: any) => a.id === storedActiveId)) {
                    setSelectedAddressId(storedActiveId)
                } else {
                    const defaultAddress = list.find((a: any) => a.is_default)
                    if (defaultAddress) {
                        setSelectedAddressId(defaultAddress.id)
                    } else if (list.length > 0) {
                        setSelectedAddressId(list[0].id)
                    }
                }
            }
        } catch (err) {
            console.error("Error loading addresses:", err)
        } finally {
            setLoadingAddresses(false)
        }
    }

    const buildAddressString = (a: any) =>
        `${a.street}, ${a.number}${a.complement ? `, ${a.complement}` : ""} - ${a.neighborhood}, ${a.city} - ${a.state}, ${a.zip_code}`

    const handleAddressSelect = (addressId: string) => {
        setSelectedAddressId(addressId)
        const addr = userAddresses.find(a => a.id === addressId)
        notifyAddressUpdated(addressId, addr)
    }

    const handleSetDefaultAddress = async (addressId: string) => {
        if (!userId) return
        const csrfToken = await fetchCSRFTokenSingleton() || ""
        const result = await updateAddressAction({
            addressId,
            entityId: userId,
            entityType: "user",
            isDefault: true,
            csrf_token: csrfToken,
        })
        if (!result.error) {
            await loadUserAddresses()
            notifyAddressUpdated()
        } else {
            setDeliveryError(result.error)
        }
    }

    const handleNewAddressSaved = async (savedAddress: any) => {
        if (savedAddress) {
            setUserAddresses(prev => [...prev, savedAddress])
            setSelectedAddressId(savedAddress.id)
            notifyAddressUpdated(savedAddress.id, savedAddress, (savedAddress as any)?.citySlug)
        } else {
            await loadUserAddresses()
            notifyAddressUpdated()
        }
        setShowAddressForm(false)
        setDeliveryError(null)
    }

    const pricing = useMemo(() => {
        const base = Number(service.price) || 0
        const promo = Number(service.promotional_price) || 0
        const hasPromo = promo > 0 && promo < base
        const effective = hasPromo ? promo : base

        // Compute best price: compares manual promo vs campaign discount
        const campaignPricingResult = computeItemDisplayPrice(
            base, hasPromo ? promo : null,
            activePromotions,
            { productId: service.id, serviceId: service.id, categoryId: service.category_id || undefined },
        )

        const bestPrice = campaignPricingResult.bestPrice
        const discountSource = campaignPricingResult.discountSource
        const hasCampaignDiscount = discountSource === "campaign"
        const hasManualPromo = discountSource === "manual"
        const total = bestPrice

        // Real Pix Discount from Partner's payment methods
        const activePixMethods = (partner.paymentMethods || []).filter((m: any) => toCanonicalPaymentType(m.type || m.payment_type) === "pix" && m.is_active)
        const pixMethod = activePixMethods.find((m: any) => m.is_online_default) || activePixMethods.find((m: any) => m.is_default) || activePixMethods[0]
        const pixDiscountPercent = pixMethod?.discount_percent || 0
        const pixTotal = bestPrice * (1 - (pixDiscountPercent / 100))

        // Real Installments from Partner's credit card method
        const activeCcMethods = (partner.paymentMethods || []).filter((m: any) => toCanonicalPaymentType(m.type || m.payment_type) === "credit_card" && m.is_active)
        const ccMethod = activeCcMethods.find((m: any) => m.is_online_default) || activeCcMethods.find((m: any) => m.is_default) || activeCcMethods[0]
        const hasCC = !!ccMethod
        const maxInstallments = ccMethod?.max_installments || 1
        const installmentPrice = bestPrice / maxInstallments

        const campaignDiscountLabel = hasCampaignDiscount && activePromo
            ? activePromo.discountType === "percentage"
                ? `${activePromo.discountValue}%`
                : `${formatCurrency(campaignPricingResult.campaignDiscount)}`
            : ""

        return {
            current: effective, bestPrice, original: base,
            hasCampaignDiscount, hasManualPromo, total,
            pix: pixTotal,
            pixDiscountPercent,
            hasCC, maxInstallments, installment: installmentPrice,
            discountPercent: Math.round(((base - promo) / base) * 100),
            totalDiscountPercent: base > 0 ? Math.round(((base - bestPrice) / base) * 100) : 0,
            campaignDiscountLabel,
        }
    }, [service, partner, activePromo, activePromotions])

    // Automatically calculate travel fee when selectedAddress changes (for logged in users)
    useEffect(() => {
        const targetPartnerId = partner.partner_id || partner.id
        if (!selectedAddress || !targetPartnerId) return
        let active = true

        async function calculateForAddress() {
            // Só cobra/valida deslocamento quando o serviço aceita atendimento no endereço do cliente.
            if (!service?.fulfillment_modes?.includes("customer_location")) {
                setDeliveryError(null)
                setDeliveryFee(null)
                setTravelDistanceKm(null)
                setTravelOutOfRadius(false)
                setTravelFeeMode(null)
                setTravelMaxKm(null)
                setCalculatedAddress(null)
                setShippingState("initial")
                setCep("")
                setDeliveryLoading(false)
                return
            }
            setDeliveryLoading(true)
            setDeliveryError(null)
            setTravelOutOfRadius(false)
            try {
                const addressStr = buildAddressString(selectedAddress)
                setCalculatedAddress(`${selectedAddress.city} - ${selectedAddress.state}`)
                setShippingState("calculated")
                setCep(selectedAddress.zip_code || "")

                const destinationCoords = (selectedAddress?.latitude != null && selectedAddress?.longitude != null)
                    ? { lat: Number(selectedAddress.latitude), lng: Number(selectedAddress.longitude) }
                    : null

                const quote = await checkServiceAttendanceAction({
                    partnerId: targetPartnerId,
                    storeId: partner.store_id || (service as any)?.store_id || (service as any)?.stores?.id || null,
                    serviceId: service.id,
                    deliveryAddress: addressStr,
                    destinationCoords,
                })
                if (!active) return
                if (quote.success) {
                    setDeliveryFee(Number(quote.fee || 0))
                    setTravelDistanceKm(quote.distanceKm ?? null)
                    setTravelOutOfRadius(Boolean(quote.outOfRadius))
                    setTravelFeeMode(quote.mode ?? null)
                    setTravelMaxKm(quote.maxServiceKm ?? null)
                    setDeliveryError(null)
                } else {
                    setDeliveryFee(null)
                    setTravelDistanceKm(quote.distanceKm ?? null)
                    setTravelOutOfRadius(Boolean(quote.outOfRadius))
                    setTravelFeeMode(null)
                    setDeliveryError(quote.outOfRadius ? null : (quote.error || "Não atendemos neste endereço."))
                }
            } catch (err) {
                if (active) {
                    setDeliveryError("Erro ao calcular o deslocamento.")
                    setDeliveryFee(null)
                    setTravelDistanceKm(null)
                    setTravelOutOfRadius(false)
                    setCalculatedAddress(null)
                }
            } finally {
                if (active) setDeliveryLoading(false)
            }
        }

        calculateForAddress()
        return () => { active = false }
    }, [selectedAddress, partner.partner_id, partner.id, partner.store_id, service.id, service?.fulfillment_modes])

    // Automatically calculate travel fee when CEP becomes 8 digits (when no saved address is selected)
    useEffect(() => {
        if (selectedAddress) return
        const cleanedCep = cep.replace(/\D/g, "")
        if (cleanedCep.length !== 8) {
            setDeliveryFee(null)
            setDeliveryError(null)
            setTravelDistanceKm(null)
            setTravelOutOfRadius(false)
            setTravelFeeMode(null)
            setTravelMaxKm(null)
            setCalculatedAddress(null)
            setShippingState("initial")
            return
        }

        const targetPartnerId = partner.partner_id || partner.id
        if (!targetPartnerId) return

        let active = true
        async function calculateForCep() {
            if (!service?.fulfillment_modes?.includes("customer_location")) {
                setDeliveryError(null)
                setDeliveryFee(null)
                setTravelDistanceKm(null)
                setTravelOutOfRadius(false)
                setCalculatedAddress(null)
                setShippingState("initial")
                setDeliveryLoading(false)
                return
            }
            setDeliveryLoading(true)
            setDeliveryError(null)
            setTravelOutOfRadius(false)
            try {
                const response = await fetch(`/api/cep?cep=${cleanedCep}`)
                const data = await response.json()
                if (!active) return

                if (data.erro || data.error) {
                    setDeliveryError("CEP não encontrado.")
                    setDeliveryFee(null)
                    setTravelDistanceKm(null)
                    setCalculatedAddress(null)
                    return
                }

                const addressStr = `${data.logradouro || "Rua"}, S/N - ${data.bairro || "Bairro"}, ${data.localidade || "Cidade"} - ${data.uf || "UF"}, ${cleanedCep}`
                setCalculatedAddress(`${data.localidade} - ${data.uf}`)
                setShippingState("calculated")

                const quote = await checkServiceAttendanceAction({
                    partnerId: targetPartnerId,
                    storeId: partner.store_id || (service as any)?.store_id || (service as any)?.stores?.id || null,
                    serviceId: service.id,
                    deliveryAddress: addressStr,
                })
                if (!active) return
                if (quote.success) {
                    setDeliveryFee(Number(quote.fee || 0))
                    setTravelDistanceKm(quote.distanceKm ?? null)
                    setTravelOutOfRadius(Boolean(quote.outOfRadius))
                    setTravelFeeMode(quote.mode ?? null)
                    setTravelMaxKm(quote.maxServiceKm ?? null)
                    setDeliveryError(null)
                } else {
                    setDeliveryFee(null)
                    setTravelDistanceKm(quote.distanceKm ?? null)
                    setTravelOutOfRadius(Boolean(quote.outOfRadius))
                    setTravelFeeMode(null)
                    setDeliveryError(quote.outOfRadius ? null : (quote.error || "Não atendemos neste CEP."))
                }
            } catch (err) {
                if (active) {
                    setDeliveryError("Erro ao calcular o deslocamento.")
                    setDeliveryFee(null)
                    setTravelDistanceKm(null)
                    setTravelOutOfRadius(false)
                    setCalculatedAddress(null)
                }
            } finally {
                if (active) setDeliveryLoading(false)
            }
        }

        calculateForCep()
        return () => { active = false }
    }, [cep, partner.partner_id, partner.id, partner.store_id, selectedAddress, service.id, service?.fulfillment_modes])

    useEffect(() => { setIsMounted(true) }, [])
    useEffect(() => { if (!userId && user?.id) setUserId(user.id) }, [userId, user])

    // ─── Derived ──────────────────────────────────────────────────────────────

    const serviceImages = useMemo(() => {
        const rawImages = (service.images || [])
            .filter((img: string) => typeof img === "string" && img.trim())
        const cleanImages = filterUnflaggedImages(
            rawImages,
            service.moderation_status,
            (service as any).moderation_reason,
            (service as any).flagged_images,
        )
        const images = cleanImages.map((img: string) => getR2ImageUrl(img, "large"))
        if (images.length > 0) return images
        if (service.video_type && service.video_url && service.moderation_status !== "flagged") return []
        const videoThumb = service.video_thumbnail
        if (videoThumb && String(videoThumb).trim() && service.moderation_status !== "flagged") {
            const url = String(videoThumb)
            return [url.startsWith("http") ? url : getR2ImageUrl(url, "large")]
        }
        return [PLACEHOLDER]
    }, [service.images, service.moderation_status, (service as any).moderation_reason, (service as any).flagged_images, service.video_thumbnail, service.video_type, service.video_url])

    const galleryItems = useMemo(() => {
        const videoType = service.video_type
        const hasVideo = videoType && service.video_url && service.moderation_status !== "flagged"
        const videoItems = hasVideo ? [{
            type: "video" as const,
            src: String(service.video_url),
            poster: service.video_thumbnail ? (String(service.video_thumbnail).startsWith("http") ? String(service.video_thumbnail) : getR2ImageUrl(String(service.video_thumbnail), "large")) : undefined,
            provider: videoType,
            providerId: service.video_provider_id || undefined,
        }] : []

        return [
            ...videoItems,
            ...serviceImages.map((src: string) => ({ type: "image" as const, src })),
        ]
    }, [service.video_type, service.video_url, service.video_thumbnail, service.video_provider_id, service.moderation_status, serviceImages])

    const renderGalleryItem = (
        item: (typeof galleryItems)[number] | undefined,
        className: string,
        alt: string,
        layout: "inline" | "lightbox" = "inline",
    ) => {
        if (!item) {
            return <motion.img key="placeholder" src={PLACEHOLDER} className={className} alt={alt} custom={slideDirection} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} />
        }
        if (item.type === "video") {
            const shellClass =
                layout === "lightbox"
                    ? "w-full h-full min-h-[50vh] max-h-[85vh] max-w-[min(96vw,1100px)] flex items-center justify-center"
                    : "absolute inset-0 w-full h-full"
            const mediaClass = layout === "lightbox" ? "w-full h-full min-h-[50vh] max-h-[85vh] aspect-video border-0" : "absolute inset-0 w-full h-full border-0"

            if (item.provider === "youtube" && item.providerId) {
                return (
                    <motion.div key={item.src} className={shellClass} custom={slideDirection} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }}>
                        <iframe src={`https://www.youtube.com/embed/${item.providerId}`} title={alt} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen className={mediaClass} />
                    </motion.div>
                )
            }
            if (item.provider === "vimeo" && item.providerId) {
                return (
                    <motion.div key={item.src} className={shellClass} custom={slideDirection} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }}>
                        <iframe src={`https://player.vimeo.com/video/${item.providerId}`} title={alt} loading="lazy" allow="fullscreen; picture-in-picture" allowFullScreen className={mediaClass} />
                    </motion.div>
                )
            }
            return (
                <motion.div key={item.src} className={shellClass} custom={slideDirection} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }}>
                    <video src={item.src} poster={item.poster} controls preload="metadata" playsInline className={mediaClass} />
                </motion.div>
            )
        }
        return <motion.img key={item.src} src={item.src} className={className} alt={alt} custom={slideDirection} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} />
    }

    const goToImage = useCallback((index: number) => {
        setSlideDirection(index > activeImgIndex ? 1 : -1)
        setActiveImgIndex(index)
    }, [activeImgIndex])

    const goToPrev = useCallback(() => {
        setSlideDirection(-1)
        setActiveImgIndex((p: number) => (p - 1 + galleryItems.length) % galleryItems.length)
    }, [galleryItems.length])

    const goToNext = useCallback(() => {
        setSlideDirection(1)
        setActiveImgIndex((p: number) => (p + 1) % galleryItems.length)
    }, [galleryItems.length])

    const lightboxNav = useCallback((dir: 1 | -1) => {
        lightboxJustOpened.current = false
        setSlideDirection(dir)
        setLightboxActiveImg((p: number) => (p + dir + galleryItems.length) % galleryItems.length)
    }, [galleryItems.length])

    const openLightbox = useCallback((index: number) => {
        lightboxJustOpened.current = true
        setLightboxActiveImg(index)
        setIsLightboxOpen(true)
    }, [])

    const durationMinutes = Number(service.duration_minutes || 60)
    const bufferMinutes = Number(service.buffer_minutes || 0)
    const price = Number(service.price || 0)
    const schedulingEnabled = true
    const categoryName = (service as any).service_categories?.name || "Serviço"
    const isStartingAt = service.price_type === "starting_at"
    const isFree = service.price_type === "free"
    const pricePrefix = isStartingAt ? "A partir de " : ""
    const billingSuffix = getBillingUnitSuffix(service.billing_unit)

    const preparationEstimate = useMemo(() => computeOrderPreparationEstimate({
        products: [{
            availability_value: Number(service.availability_value || 0),
            availability_unit: service.availability_unit || "Minutos",
        }],
        openingHours: partner.opening_hours || null,
        pickupWindowMinutes: 30,
        deliveryTimeEstimateMinutes: 0,
    }), [service, partner.opening_hours])

    const avgRating = useMemo(() =>
        reviews.length > 0 ? reviews.reduce((s: number, r: any) => s + r.rating, 0) / reviews.length : 0,
        [reviews]
    )

    const displayRating = useMemo(() => {
        if (reviews.length >= 3) return avgRating.toFixed(1)
        if (partner.rating > 0) return Number(partner.rating).toFixed(1)
        return "-"
    }, [reviews, avgRating, partner.rating])

    // No fluxo via WhatsApp, vendas e avaliação da Dudit não representam a
    // operação da loja. Nesse caso o card mostra apenas a data de cadastro.
    const isWhatsappFlow = orderFlow ? orderFlow === "whatsapp" : partner.orderFlow === "whatsapp"

    const formattedJoinedDate = useMemo(() => {
        if (!partner.created_at) return "Recente"
        try {
            const date = new Date(partner.created_at)
            return date.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
        } catch {
            return "Recente"
        }
    }, [partner.created_at])

    const reputationLevel = useMemo(() => {
        const sales = partner.vendas_totais || 0
        const rating = partner.rating || 5.0
        if (sales >= 2000 && rating >= 4.7) {
            return { name: "Diamante", badge: <img src="/images/selos/Diamante.png" alt="Diamante" className="h-5 w-5" />, color: "text-brand-green bg-green-50/50 border-green-200", description: "Profissional Diamante com excelente histórico de atendimento.", level: 5 }
        }
        if (sales >= 500 && rating >= 4.5) {
            return { name: "Platina", badge: <img src="/images/selos/Platina.png" alt="Platina" className="h-5 w-5" />, color: "text-brand-green bg-green-50/50 border-green-200", description: "Profissional Destaque Platina na Dudit.", level: 4 }
        }
        if (sales >= 100 && rating >= 4.3) {
            return { name: "Ouro", badge: <img src="/images/selos/Ouro.png" alt="Ouro" className="h-5 w-5" />, color: "text-brand-green bg-green-50/50 border-green-200", description: "Profissional com reputação Ouro e ótimo serviço.", level: 3 }
        }
        if (sales >= 20 && rating >= 4.0) {
            return { name: "Prata", badge: <img src="/images/selos/Prata.png" alt="Prata" className="h-5 w-5" />, color: "text-brand-green bg-green-50/50 border-green-200", description: "Profissional Prata consistente na plataforma.", level: 2 }
        }
        return { name: "Bronze", badge: <img src="/images/selos/Bronze.png" alt="Bronze" className="h-5 w-5" />, color: "text-brand-green bg-green-50/50 border-green-200", description: "Profissional Bronze iniciando seus serviços na Dudit.", level: 1 }
    }, [partner])

    const partnerProfileImageUrl = useMemo(() => {
        return getR2ImageUrl(partner.store_avatar, "thumb")
    }, [partner.store_avatar])

    const selectedStaff = useMemo(() => staff.find((s) => s.id === selectedStaffId), [staff, selectedStaffId])

    // ─── Date navigation ──────────────────────────────────────────────────────

    const today = useMemo(() => {
        const d = new Date()
        d.setHours(0, 0, 0, 0)
        return d
    }, [])

    const dates = useMemo(() => {
        const start = new Date(today)
        start.setDate(today.getDate() + weekOffset * 7)
        return generateDateRange(start, 7)
    }, [today, weekOffset])

    const currentMonth = useMemo(() => {
        if (dates.length === 0) return ""
        return dates[0].date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    }, [dates])

    const isClosedOnSelectedDate = useMemo(() => {
        if (!selectedDate) return false
        if (!partner.opening_hours) return false

        const DAYS_OF_WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
        const [year, month, day] = selectedDate.split("-").map(Number)
        const dateObj = new Date(year, month - 1, day)
        const dayOfWeek = DAYS_OF_WEEK[dateObj.getDay()]

        const normalized = normalizeOpeningHours(partner.opening_hours)
        const daySchedule = normalized[dayOfWeek]
        return daySchedule ? !daySchedule.enabled : false
    }, [selectedDate, partner.opening_hours])

    // ─── Fetch slots on date/staff change ─────────────────────────────────────

    useEffect(() => {
        if (!selectedDate || !selectedStaffId || !partner.id) return

        setIsLoadingSlots(true)
        setSelectedTime("")
        getPublicAvailableTimeSlots(
            partner.id,
            selectedStaffId,
            selectedDate,
            durationMinutes,
            bufferMinutes,
            partner.store_id
        ).then((result) => {
            if (result.success) {
                setAvailableSlots(result.slots)
            } else {
                setAvailableSlots([])
            }
            setIsLoadingSlots(false)
        })
    }, [selectedDate, selectedStaffId, partner.id, partner.store_id, durationMinutes, bufferMinutes])

    // Auto-select first date
    useEffect(() => {
        if (dates.length > 0 && !selectedDate) {
            setSelectedDate(dates[0].dateStr)
        }
    }, [dates, selectedDate])

    // ─── Handlers ─────────────────────────────────────────────────────────────

    const buildBookingPayload = useCallback(() => {
        const resolvedPartnerId = service.partner_id || partner?.partner_id || partner?.id
        const resolvedStoreId = service.store_id || partner?.store_id || undefined

        return {
            serviceId: service.id,
            partnerId: resolvedPartnerId,
            storeId: resolvedStoreId,
            booking: {
                staffId: selectedStaffId,
                staffName: selectedStaff?.name || "Profissional",
                date: selectedDate,
                time: selectedTime,
                serviceName: service.name,
                price: pricing.bestPrice,
                durationMinutes,
                storeId: resolvedStoreId,
            },
        }
    }, [selectedStaffId, selectedStaff, selectedDate, selectedTime, service, partner, pricing.bestPrice, durationMinutes])

    // Agendamento pela Dudit depende da cota de agendamentos E do checkout
    // (a reserva termina no checkout). Quando qualquer um bloqueia, o
    // agendamento continua pelo WhatsApp da loja.
    const bookingOpen = appointmentsViaDudit && appointmentsOpen && checkoutOpen
    const openBookingWhatsApp = useCallback(() => {
        const cleanPhone = partner.phone ? String(partner.phone).replace(/\D/g, "") : ""
        const formattedPhone = cleanPhone.startsWith("55") ? cleanPhone : cleanPhone.length >= 10 ? `55${cleanPhone}` : cleanPhone
        if (!formattedPhone) {
            notifyError("WhatsApp indisponível", "A loja não cadastrou um número de WhatsApp para atendimento.")
            return
        }
        const msg = encodeURIComponent(`Olá! Vi o serviço "${service.name}" na Dudit e gostaria de agendar um horário.`)
        window.open(`https://wa.me/${formattedPhone}?text=${msg}`, "_blank")
    }, [partner.phone, service.name, notifyError])

    const handleBookNowCheckout = useCallback(async () => {
        if (partner.isShowcaseActive === false) {
            notifyError("Erro", "Esta vitrine está temporariamente inativa e não está aceitando novos pedidos.")
            return
        }
        if (isClosedAndBlocking) {
            notifyError("Erro", "Esta loja está fechada no momento e não está aceitando novos pedidos.")
            return
        }
        if (!bookingOpen) {
            openBookingWhatsApp()
            return
        }

        if (!userId) {
            router.push("/auth/login?next=" + encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : ""))
            return
        }
        if (!selectedDate || !selectedTime || !selectedStaffId) {
            notifyError("Erro", "Selecione data, horário e profissional.")
            return
        }

        setIsBooking(true)
        try {
            const token = await fetchCSRFTokenSingleton() || ""

            let cartItemId: string | undefined
            const payload = buildBookingPayload()
            const result = await prepareServiceBookingCheckoutAction({
                ...payload,
                csrf_token: token,
            })
            if ("error" in result && result.error) {
                console.warn("[handleBookNowCheckout] Checkout error:", result.error)
                notifyError("Erro", result.error || "Não foi possível iniciar o checkout.")
                return
            }
            cartItemId = result.cartItemId
            invalidateCartCache()

            const lineLabel = selectedDate && selectedTime
                ? `${service.name} - ${selectedDate} ${selectedTime}`
                : service.name

            const cartLine = cartItemId
                ? [{
                    cartItemId,
                    itemType: "service_booking" as const,
                    serviceId: service.id,
                    productId: service.id,
                    quantity: 1,
                }]
                : []

            const checkoutData = {
                source: "cart" as const,
                partnerId: payload.partnerId,
                storeId: payload.storeId || undefined,
                products: [{
                    id: service.id,
                    name: lineLabel,
                    price: pricing.bestPrice,
                    quantity: 1,
                }],
                partnerInfo: {
                    address: partner?.addresses?.[0] || {},
                    paymentMethods: (partner?.payment_methods || []).map((m: any) => m.payment_type || m.type).filter(Boolean),
                    mpConnected: !!partner?.mp_user_id,
                    mpPublicKey: partner?.mp_public_key,
                    store_name: partner?.store_name,
                    openingHours: partner?.opening_hours || null,
                },
                cartItems: cartLine,
                deliverySettings: null,
            }

            sessionStorage.setItem("checkout_session", JSON.stringify(checkoutData))
            router.push("/checkout")
        } catch (err: any) {
            console.error("[handleBookNowCheckout] Unexpected error:", err)
            notifyError("Erro", err?.message || "Erro inesperado ao iniciar checkout.")
        } finally {
            setIsBooking(false)
        }
    }, [userId, router, selectedDate, selectedTime, selectedStaffId, buildBookingPayload, service, partner, pricing.bestPrice, isClosedAndBlocking, notifyError, bookingOpen, openBookingWhatsApp])

    const handleAddBookingToCart = useCallback(async () => {
        if (partner.isShowcaseActive === false) {
            notifyError("Erro", "Esta vitrine está temporariamente inativa e não está aceitando novos pedidos.")
            return
        }
        if (isClosedAndBlocking) {
            notifyError("Erro", "Esta loja está fechada no momento e não está aceitando novos pedidos.")
            return
        }
        if (!bookingOpen) {
            openBookingWhatsApp()
            return
        }

        if (!userId) {
            router.push("/auth/login?next=" + encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : ""))
            return
        }
        if (!selectedDate || !selectedTime || !selectedStaffId) {
            notifyError("Erro", "Selecione data, horário e profissional.")
            return
        }

        setIsBooking(true)
        try {
            const token = await fetchCSRFTokenSingleton() || ""
            const payload = buildBookingPayload()
            const result = await addServiceBookingToCartAction({
                ...payload,
                csrf_token: token,
            })
            if (result.success) {
                invalidateCartCache()
                notifySuccess("Adicionado à sacola", "O serviço foi adicionado à sacola.")
            } else {
                console.warn("[handleAddBookingToCart] Add to cart error:", result.error)
                notifyError("Erro", result.error || "Não foi possível adicionar à sacola.")
            }
        } catch (err: any) {
            console.error("[handleAddBookingToCart] Unexpected error:", err)
            notifyError("Erro", err?.message || "Erro inesperado ao adicionar à sacola.")
        } finally {
            setIsBooking(false)
        }
    }, [userId, router, selectedDate, selectedTime, selectedStaffId, buildBookingPayload, partner.isShowcaseActive, isClosedAndBlocking, notifySuccess, notifyError, bookingOpen, openBookingWhatsApp])

    const handleRequestQuoteClick = useCallback(() => {
        if (isProductOwner) return
        const isWhatsappFlow = partner.orderFlow === "whatsapp"
        if (!quotesOpen || isWhatsappFlow || !quotesViaDudit) {
            const cleanPhone = partner.phone ? partner.phone.replace(/\D/g, "") : ""
            const formattedPhone = cleanPhone.startsWith("55") ? cleanPhone : cleanPhone.length >= 10 ? `55${cleanPhone}` : cleanPhone
            const startingPriceFormatted = formatCurrency(Number(service.price || 0))
            const whatsappMsg = encodeURIComponent(`Olá! Vi o serviço "${service.name}" na Dudit (a partir de ${startingPriceFormatted}) e gostaria de solicitar um orçamento para o meu caso.`)
            const whatsappUrl = `https://wa.me/${formattedPhone}?text=${whatsappMsg}`
            window.open(whatsappUrl, "_blank")
            return
        }
        if (!userId) {
            router.push("/auth/login?next=" + encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : ""))
            return
        }
        setShowRequestQuoteModal(true)
    }, [isProductOwner, partner.phone, partner.orderFlow, service.name, service.price, userId, router, quotesViaDudit, quotesOpen])

    const handleLearnMoreClick = useCallback(() => {
        const descEl = document.getElementById("service-description")
        if (descEl) {
            descEl.scrollIntoView({ behavior: "smooth", block: "start" })
            setIsDescriptionExpanded(true)
        }
    }, [])

    const appointmentsWhatsAppUrl = useMemo(() => {
        const cleanPhone = partner.phone ? String(partner.phone).replace(/\D/g, "") : ""
        const formattedPhone = cleanPhone.startsWith("55") ? cleanPhone : cleanPhone.length >= 10 ? `55${cleanPhone}` : cleanPhone
        if (!formattedPhone) return null
        const details: string[] = []
        if (selectedDate) details.push(`dia ${selectedDate}`)
        if (selectedTime) details.push(`às ${selectedTime}`)
        if (selectedStaff?.name) details.push(`com ${selectedStaff.name}`)
        const detailSuffix = details.length > 0 ? ` (${details.join(" ")})` : ""
        const whatsappMsg = encodeURIComponent(`Olá! Vi o serviço "${service.name}" na Dudit e gostaria de agendar um horário${detailSuffix}.`)
        return `https://wa.me/${formattedPhone}?text=${whatsappMsg}`
    }, [partner.phone, service.name, selectedDate, selectedTime, selectedStaff?.name])

    const isGuestWhatsAppBooking = !userId && bookingOpen && Boolean(appointmentsWhatsAppUrl)

    // ─── Booking Panel ────────────────────────────────────────────────────────

    const BookingPanel = (
        <div className="bg-white dark:bg-dark-surface relative">
            {/* Service Info Header */}
            <div className="flex items-center gap-2 mb-4">
                <span className="text-[11px] font-bold text-brand-dark dark:text-dark-heading bg-gray-100 dark:bg-dark-border/50 px-2 py-0.5 rounded uppercase tracking-wider">
                    {service.service_type === "online" ? "Remoto" : service.service_type === "hybrid" ? "Híbrido" : "Presencial"}
                </span>
                <span className="text-brand-inactive-text dark:text-dark-body text-xs">|</span>
                {showPrice && (!service.billing_unit || service.billing_unit === 'per_service') && (
                    <div className="flex items-center text-sm text-brand-inactive-text dark:text-dark-body text-[13px] font-semibold">
                        <span>Duração: {formatDuration(durationMinutes)}</span>
                        {bufferMinutes > 0 && (
                            <span>+ {bufferMinutes}min intervalo</span>
                        )}
                    </div>
                )}
            </div>

            {/* Rating */}
            {reviews.length > 0 && (
                <div className="flex items-center gap-1.5 mb-3">
                    <StarIcon size={16} className="text-brand-green fill-brand-green" strokeWidth={0} />
                    <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">
                        {avgRating.toFixed(1)} ({reviews.length} {reviews.length === 1 ? "avaliação" : "avaliações"})
                    </span>
                </div>
            )}

            <h1 className="text-lg md:text-3xl leading-[1.1] font-medium text-brand-dark dark:text-dark-heading mb-6 tracking-tight">
                {service.name}
            </h1>

            {showPrice && activePromo && pricing.hasCampaignDiscount && (
                <div className="mb-6 flex">
                    <Badge variant="blue" icon={<TagIcon size={12} />} className="text-xs">
                        {activePromo.name}
                    </Badge>
                </div>
            )}

            {/* Price */}
            <div className="mb-6">
                {!showPrice ? (
                    <div className="space-y-1">
                        <p className="text-2xl lg:text-3xl leading-none font-bold text-brand-dark dark:text-dark-heading">
                            Preço sob consulta
                        </p>
                    </div>
                ) : (() => {
                    if (isFree) {
                        return (
                            <div className="space-y-1">
                                <p className="text-3xl leading-none font-bold text-brand-green">
                                    Gratuito
                                </p>
                            </div>
                        )
                    }

                    const hasCampaign = pricing.hasCampaignDiscount;
                    const hasProductPromo = pricing.hasManualPromo;
                    const hasPix = pricing.pixDiscountPercent > 0;
                    const displayPrice = pricing.bestPrice;
                    const pixUnitPrice = displayPrice * (1 - pricing.pixDiscountPercent / 100);

                    // Caso: Campanha (com ou sem Pix) usando o novo design de banner
                    if (hasCampaign) {
                        return (
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm text-brand-inactive-text dark:text-dark-body line-through font-normal">
                                        {pricePrefix}{formatCurrency(pricing.original)}{billingSuffix}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[10px] md:text-[11px] font-extrabold uppercase text-white shadow-sm tracking-wider whitespace-nowrap bg-brand-green">
                                        {pricing.totalDiscountPercent}% OFF
                                    </span>
                                </div>
                                {hasPix ? (
                                    <>
                                        <div className="flex items-baseline gap-2 flex-wrap">
                                            <p className="sm:text-lg md:text-4xl leading-none font-semibold text-brand-dark dark:text-dark-heading">
                                                {pricePrefix}{formatCurrency(pixUnitPrice)}{billingSuffix}
                                            </p>
                                            <span className="text-xs md:text-sm font-semibold text-brand-green">no Pix</span>
                                        </div>
                                        <p className="text-xs md:text-[0.875rem] text-brand-inactive-text dark:text-dark-body mt-1">
                                            ou {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix} em outros meios
                                        </p>
                                    </>
                                ) : (
                                    <div className="flex items-baseline gap-2 flex-wrap">
                                        <p className="sm:text-lg md:text-4xl leading-none font-semibold text-brand-dark dark:text-dark-heading">
                                            {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix}
                                        </p>
                                    </div>
                                )}
                                <Button
                                    variant="link"
                                    onClick={() => setShowPaymentMethodsModal(true)}
                                    className="text-xs font-medium text-brand-green mt-3 px-0 py-0 block text-left hover:underline"
                                >
                                    Ver opções de pagamento
                                </Button>
                            </div>
                        );
                    }

                    // Caso: Produto Promo + Pix
                    if (hasProductPromo && hasPix) {
                        return (
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm text-brand-inactive-text dark:text-dark-body line-through font-normal">{formatCurrency(pricing.original)}</span>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[10px] md:text-[11px] font-extrabold uppercase text-white shadow-sm tracking-wider whitespace-nowrap bg-brand-green">
                                        {pricing.discountPercent}% OFF
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-2xl lg:text-3xl leading-none font-bold text-brand-dark dark:text-dark-heading">
                                        {pricePrefix}{formatCurrency(pixUnitPrice)}{billingSuffix}
                                    </p>
                                    <span className="text-sm font-semibold text-brand-green">no Pix</span>
                                </div>
                                <p className="text-xs md:text-[0.875rem] text-brand-inactive-text dark:text-dark-body mt-1">
                                    ou {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix} em outros meios
                                </p>
                                <Button variant="link" onClick={() => setShowPaymentMethodsModal(true)} className="text-xs font-medium text-brand-green mt-3 px-0 py-0 block text-left">
                                    Ver opções de pagamento
                                </Button>
                            </div>
                        );
                    }

                    // Caso: Só produto promo
                    if (hasProductPromo && !hasPix) {
                        return (
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm text-brand-inactive-text dark:text-dark-body line-through font-normal">{formatCurrency(pricing.original)}</span>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[10px] md:text-[11px] font-extrabold uppercase text-white shadow-sm tracking-wider whitespace-nowrap bg-brand-green">
                                        {pricing.discountPercent}% OFF
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <p className="text-2xl lg:text-3xl leading-none font-bold text-brand-dark dark:text-dark-heading">
                                        {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix}
                                    </p>
                                </div>
                                <Button variant="link" onClick={() => setShowPaymentMethodsModal(true)} className="text-xs font-medium text-brand-green mt-3 px-0 py-0 block text-left">
                                    Ver opções de pagamento
                                </Button>
                            </div>
                        );
                    }

                    // Caso: Só Pix
                    if (!hasCampaign && !hasProductPromo && hasPix) {
                        return (
                            <div className="space-y-1">
                                <span className="text-sm text-brand-inactive-text dark:text-dark-body line-through font-normal">{formatCurrency(pricing.original)}</span>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-2xl lg:text-3xl leading-none font-bold text-brand-dark dark:text-dark-heading">
                                        {pricePrefix}{formatCurrency(pixUnitPrice)}{billingSuffix}
                                    </p>
                                    <span className="text-sm text-brand-green font-medium mt-auto">{pricing.pixDiscountPercent}% no Pix</span>
                                </div>
                                <p className="text-xs md:text-[0.875rem] text-brand-inactive-text dark:text-dark-body mt-1">
                                    ou {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix} em outros meios
                                </p>
                                <Button variant="link" onClick={() => setShowPaymentMethodsModal(true)} className="text-xs font-medium text-brand-green mt-3 px-0 py-0 block text-left">
                                    Ver opções de pagamento
                                </Button>
                            </div>
                        );
                    }

                    // Caso: Sem desconto algum
                    return (
                        <div className="space-y-1">
                            <p className="text-2xl lg:text-3xl leading-none font-bold text-brand-dark dark:text-dark-heading">
                                {pricePrefix}{formatCurrency(displayPrice)}{billingSuffix}
                            </p>
                            <Button variant="link" onClick={() => setShowPaymentMethodsModal(true)} className="text-xs font-medium text-brand-green mt-3 px-0 py-0 block text-left">
                                Ver opções de pagamento
                            </Button>
                        </div>
                    );
                })()}
            </div>

            {/* Brinde de Campanha discreto */}
            {giftDetails && (
                <div className="mb-6 p-3 bg-brand-green/5 dark:bg-brand-green/10 border border-brand-green/15 rounded-xl flex items-center justify-between gap-3 animate-fade-in select-none">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 relative rounded-lg overflow-hidden border border-brand-green/20 shrink-0 bg-white flex items-center justify-center">
                            {giftDetails.image_url ? (
                                <img
                                    src={getR2ImageUrl(giftDetails.image_url, "thumbnail")}
                                    alt={giftDetails.name}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-brand-green animate-pulse">
                                    <polyline points="20 12 20 22 4 22 4 12" />
                                    <rect x="2" y="7" width="20" height="5" />
                                    <line x1="12" y1="22" x2="12" y2="7" />
                                    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
                                    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
                                </svg>
                            )}
                        </div>
                        <div className="flex flex-col text-left">
                            <div className="flex items-center gap-1.5">
                                <span className="text-[9px] font-extrabold tracking-wider px-1.5 py-0.5 rounded bg-brand-green/10 text-brand-green border border-brand-green/20 uppercase">
                                    Brinde Incluso
                                </span>
                            </div>
                            <span className="text-xs md:text-sm font-bold text-brand-dark dark:text-dark-heading mt-0.5">
                                {giftDetails.name}
                            </span>
                            {activeGiftPromo?.minSpendAmount ? (
                                <span className="text-[10px] text-brand-inactive-text dark:text-dark-body mt-0.5">
                                    Em compras deste item acima de {formatCurrency(activeGiftPromo.minSpendAmount)}
                                </span>
                            ) : null}
                        </div>
                    </div>
                    <div className="shrink-0 text-brand-green text-[10px] md:text-xs font-bold bg-brand-green/10 border border-brand-green/20 rounded-full px-2 py-1 select-none">
                        GRÁTIS
                    </div>
                </div>
            )}

            {/* ── Staff Selection (Fixed price only) ── */}
            {showPrice && !isStartingAt && staff.length > 0 && (
                <div className="mb-6">
                    <label className="block text-sm font-bold text-brand-dark dark:text-dark-heading mb-3">Profissional</label>
                    <div className="flex flex-wrap gap-2">
                        {staff.map((member) => (
                            <button
                                key={member.id}
                                onClick={() => setSelectedStaffId(member.id)}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-bold transition-all ${selectedStaffId === member.id
                                    ? "border-brand-green bg-green-50 dark:bg-dark-border/50 text-brand-green"
                                    : "border-brand-border text-brand-dark dark:text-dark-heading hover:border-gray-300 dark:hover:border-dark-border bg-white dark:bg-dark-surface"
                                    }`}
                            >
                                <UserProfileImage fullName={member.name} className="w-6 h-6" />
                                {member.name}
                                {selectedStaffId === member.id && <CheckIcon size={14} />}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Date Selection (Fixed price only) ── */}
            {showPrice && !isStartingAt && (
                <div className="mb-6">
                    <div className="flex justify-between items-center mb-4">
                        <label className="text-sm font-bold text-brand-dark dark:text-dark-heading capitalize">{currentMonth}</label>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setWeekOffset(Math.max(0, weekOffset - 1))}
                                disabled={weekOffset === 0}
                                className="text-brand-inactive-text dark:text-dark-body hover:text-brand-dark dark:text-dark-heading disabled:opacity-30 transition-colors"
                            >
                                <ChevronLeftIcon size={16} />
                            </button>
                            <button
                                onClick={() => setWeekOffset(weekOffset + 1)}
                                className="text-brand-dark dark:text-dark-heading transition-colors"
                            >
                                <ChevronRightIcon size={16} />
                            </button>
                        </div>
                    </div>
                    <div className="flex justify-between items-center">
                        {dates.map((d) => {
                            const isSelected = selectedDate === d.dateStr
                            return (
                                <div
                                    key={d.dateStr}
                                    className="flex flex-col gap-2 cursor-pointer group items-center"
                                    onClick={() => { setSelectedDate(d.dateStr); setSelectedTime("") }}
                                >
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${isSelected
                                        ? "bg-brand-dark text-white"
                                        : "text-brand-dark dark:text-dark-heading border border-gray-200 dark:border-dark-border hover:border-brand-dark"
                                        }`}>
                                        {d.num}
                                    </div>
                                    <span className={`text-xs font-medium ${isSelected ? "text-brand-dark dark:text-dark-heading" : "text-brand-inactive-text dark:text-dark-body"
                                        }`}>
                                        {d.day}
                                    </span>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {/* ── Time Slots (Fixed price only) ── */}
            {showPrice && !isStartingAt && (
                <div className="mb-6">
                    <div className="flex justify-between items-center mb-4">
                        <label className="text-sm font-bold text-brand-dark dark:text-dark-heading">Horários disponíveis</label>
                    </div>

                    {!selectedDate ? (
                        <div className="text-center py-8">
                            <IconPlaceholder
                                icon={CalendarIcon}
                                title="Selecione uma data"
                                subtitle="Escolha uma data acima para ver os horários."
                            />
                        </div>
                    ) : isLoadingSlots ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-3">
                            <Spinner />
                            <span className="text-sm text-brand-inactive-text dark:text-dark-body font-medium">Verificando disponibilidade...</span>
                        </div>
                    ) : isClosedOnSelectedDate ? (
                        <div className="text-center py-8">
                            <IconPlaceholder
                                icon={CalendarIcon}
                                title="Não é possível agendar neste dia"
                                subtitle="Este estabelecimento não abre neste dia."
                            />
                        </div>
                    ) : availableSlots.length === 0 ? (
                        <div className="text-center py-8">
                            <IconPlaceholder
                                icon={CalendarIcon}
                                title="Nenhum horário disponível"
                                subtitle="Tente outra data ou outro profissional."
                            />
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {availableSlots.map((slot) => (
                                <button
                                    key={slot}
                                    onClick={() => setSelectedTime(slot)}
                                    className={`p-2.5 rounded-lg border text-sm font-bold transition-all text-center ${selectedTime === slot
                                        ? "border-brand-dark bg-brand-dark text-white"
                                        : "border-brand-border hover:border-gray-300 dark:hover:border-dark-border text-brand-dark dark:text-dark-heading"
                                        }`}
                                >
                                    {slot}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ── Custom Quote Info (Starting at only) ── */}
            {showPrice && isStartingAt && (
                <div className="mb-6">
                    <InfoCard
                        title="Orçamento sob medida"
                        message="Este serviço possui valor inicial flexível. Solicite uma proposta para receber preços personalizados e tirar dúvidas diretamente com o prestador."
                    />
                </div>
            )}

            {/* ── CTA Buttons ── */}
            {isProductOwner && (
                <InfoCard
                    message={canBuyState.reason || (canBuyState.isOwner
                        ? "Você não pode agendar ou comprar seus próprios serviços."
                        : "Você não pode agendar serviços de um negócio do qual faz parte da equipe.")}
                    color="orange"
                    className="mb-8"
                />
            )}
            {!isProductOwner && partner.isShowcaseActive === false && (
                <InfoCard
                    title="Vitrine Inativa"
                    message="Esta vitrine está temporariamente inativa e não está aceitando novos pedidos."
                    color="orange"
                    className="mb-8"
                />
            )}
            {!isProductOwner && partner.isShowcaseActive !== false && isClosedAndBlocking && (
                <InfoCard
                    title="Loja Fechada"
                    message="Esta loja está fechada no momento e não está aceitando novos pedidos fora do horário de funcionamento."
                    color="orange"
                    className="mb-8"
                />
            )}
            {!isProductOwner && (
                !showPrice ? (
                    <div className="hidden lg:block mb-4">
                        {(() => {
                            const cleanPhone = partner.phone ? partner.phone.replace(/\D/g, "") : ""
                            const formattedPhone = cleanPhone.startsWith("55") ? cleanPhone : cleanPhone.length >= 10 ? `55${cleanPhone}` : cleanPhone
                            const whatsappMsg = encodeURIComponent(`Olá! Vi o serviço "${service.name}" na Dudit e gostaria de saber o preço.`)
                            const whatsappUrl = `https://wa.me/${formattedPhone}?text=${whatsappMsg}`
                            return (
                                <a
                                    href={whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full h-[46px] flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-lg transition-colors text-sm"
                                >
                                    <WhatsappIcon size={20} className="fill-white" />
                                    Consultar preço
                                </a>
                            )
                        })()}
                    </div>
                ) : isStartingAt ? (
                    <div className="hidden lg:block space-y-2.5 mb-4">
                        <Button
                            onClick={handleRequestQuoteClick}
                            className="w-full h-[46px]"
                        >
                            <span className="flex items-center gap-2">
                                <FileTextIcon size={18} />
                                Solicitar orçamento
                            </span>
                        </Button>
                    </div>
                ) : !bookingOpen ? (
                    <div className="hidden lg:block mb-4">
                        {appointmentsWhatsAppUrl ? (
                            <a
                                href={appointmentsWhatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full h-[46px] flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-lg transition-colors text-sm"
                            >
                                <WhatsappIcon size={20} className="fill-white" />
                                Agendar pelo WhatsApp
                            </a>
                        ) : (
                            <InfoCard
                                title="Agendamento pelo WhatsApp"
                                message="O vendedor não cadastrou um número de WhatsApp. Tente novamente mais tarde."
                                color="orange"
                            />
                        )}
                    </div>
                ) : isGuestWhatsAppBooking && appointmentsWhatsAppUrl ? (
                    <div className="hidden lg:block space-y-2 mb-4">
                        <a
                            href={appointmentsWhatsAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full h-[46px] flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-lg transition-colors text-sm"
                        >
                            <WhatsappIcon size={20} className="fill-white" />
                            Agendar pelo WhatsApp
                        </a>
                        <Button
                            variant="outline"
                            onClick={handleBookNowCheckout}
                            className="w-full h-[46px]"
                        >
                            Entrar para agendar na Dudit
                        </Button>
                    </div>
                ) : (
                    <div className="hidden lg:block space-y-2 mb-4">
                        <Button
                            disabled={!selectedTime || isBooking || partner.isShowcaseActive === false || isClosedAndBlocking}
                            onClick={handleBookNowCheckout}
                            className="w-full h-[46px]"
                        >
                            {partner.isShowcaseActive === false ? (
                                "Vitrine Inativa"
                            ) : isClosedAndBlocking ? (
                                "Loja Fechada"
                            ) : isBooking ? (
                                <span className="flex items-center gap-2">
                                    <Spinner />
                                    Reservando...
                                </span>
                            ) : (
                                <span className="flex items-center gap-2">
                                    <CalendarIcon size={18} />
                                    Reservar agora
                                </span>
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            disabled={!selectedTime || isBooking || partner.isShowcaseActive === false || isClosedAndBlocking}
                            onClick={handleAddBookingToCart}
                            className="w-full h-[46px]"
                        >
                            Adicionar à sacola
                        </Button>
                    </div>
                )
            )}

            {/* Atendimento / Local de realização do serviço (mesmo padrão da página de produto) */}
            {!isProductOwner && (() => {
                const supportsCustomerLocation = Boolean(service.fulfillment_modes?.includes("customer_location"))
                const supportsOnSite = Boolean(service.fulfillment_modes?.includes("on_site"))
                const hasAnyMode = supportsCustomerLocation || supportsOnSite
                const estimatedTravelDuration = estimateAverageDeliveryTime(travelDistanceKm)
                const sellerLocationLabel = [(partner as any).neighborhood, partner.city, partner.state]
                    .filter(Boolean)
                    .join(", ")

                return (
                    <FormSection className="mt-6 mb-6">
                        <div className="flex flex-col">
                            {/* Seletor de endereço / CEP apenas quando o serviço atende no endereço do cliente */}
                            {supportsCustomerLocation && (
                                <>
                                    {loadingAddresses ? (
                                        <div className="py-4 text-center text-xs text-brand-inactive-text dark:text-dark-body animate-pulse">
                                            Carregando endereços...
                                        </div>
                                    ) : userId && userAddresses.length > 0 && selectedAddress ? (
                                        <div className="flex items-center justify-between w-full py-4">
                                            <div className="flex items-stretch gap-3">
                                                <img
                                                    src="/images/Map.png"
                                                    alt="Endereço de atendimento"
                                                    className="w-10 h-10 object-cover rounded-full shrink-0"
                                                />
                                                <div className="flex flex-col justify-center">
                                                    <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">Endereço de Atendimento</p>
                                                    <p className="text-xs text-brand-inactive-text dark:text-dark-body max-w-[200px] sm:max-w-xs truncate">
                                                        {selectedAddress.street}, {selectedAddress.number}
                                                    </p>
                                                </div>
                                            </div>
                                            <Button variant="link" size="sm" className="text-brand-green font-bold hover:underline p-0" onClick={() => setShowAddressModal(true)}>
                                                Trocar
                                            </Button>
                                        </div>
                                    ) : (
                                        <div className="py-4">
                                            <CepInput
                                                value={cep}
                                                onChange={setCep}
                                                label="Calcular deslocamento"
                                            />
                                        </div>
                                    )}
                                    {!loadingAddresses && <Separator className="opacity-60" />}
                                </>
                            )}

                            {!hasAnyMode && (
                                <div className="flex justify-between items-start py-4">
                                    <div>
                                        <p className="text-sm text-brand-dark dark:text-dark-heading font-medium leading-snug">No estabelecimento / local do vendedor</p>
                                        {sellerLocationLabel && (
                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">{sellerLocationLabel}</p>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-bold text-brand-green">Grátis</p>
                                    </div>
                                </div>
                            )}

                            {/* No endereço do cliente (deslocamento) */}
                            {supportsCustomerLocation && (
                                <>
                                    <div className="flex justify-between items-start py-4">
                                        <div>
                                            <p className="text-sm text-brand-dark dark:text-dark-heading font-medium leading-snug">No endereço do cliente</p>
                                            {deliveryLoading ? (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body animate-pulse">Calculando...</p>
                                            ) : travelOutOfRadius ? (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                    Fora do raio de atendimento{travelMaxKm ? ` (até ${travelMaxKm} km)` : ""} — consulte o profissional
                                                </p>
                                            ) : deliveryError ? (
                                                <p className="text-xs text-red-500">{deliveryError}</p>
                                            ) : calculatedAddress ? (
                                                <p className="text-xs text-brand-green font-medium">
                                                    {estimatedTravelDuration ? `Tempo estimado: ${estimatedTravelDuration}` : `Para ${calculatedAddress}`}
                                                </p>
                                            ) : (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">Informe seu CEP para calcular</p>
                                            )}
                                        </div>
                                        <div className="text-right shrink-0 ml-3">
                                            {deliveryLoading ? (
                                                <Spinner />
                                            ) : travelOutOfRadius ? (
                                                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">A combinar</p>
                                            ) : deliveryError ? (
                                                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">A combinar</p>
                                            ) : deliveryFee !== null && deliveryFee === 0 && (travelFeeMode === "free" || travelDistanceKm !== null) ? (
                                                <span className="text-sm font-bold text-brand-green">Grátis</span>
                                            ) : deliveryFee !== null && deliveryFee > 0 ? (
                                                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                                    {formatCurrency(deliveryFee)}
                                                </p>
                                            ) : (
                                                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading">A combinar</p>
                                            )}
                                        </div>
                                    </div>
                                    {supportsOnSite && <Separator className="opacity-60" />}
                                </>
                            )}

                            {/* No estabelecimento / local do vendedor */}
                            {supportsOnSite && (
                                <div className="flex justify-between items-start py-4">
                                    <div>
                                        <p className="text-sm text-brand-dark dark:text-dark-heading font-medium leading-snug">No estabelecimento / local do vendedor</p>
                                        {sellerLocationLabel && (
                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">{sellerLocationLabel}</p>
                                        )}
                                    </div>
                                    <div className="text-right shrink-0 ml-3">
                                        <p className="text-sm font-bold text-brand-green">Grátis</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </FormSection>
                )
            })()}

            {/* Informações importantes Accordion */}
            <div className="border-t border-brand-border pt-4 mb-6">
                <div className="border-b border-brand-border pb-3">
                    <button
                        type="button"
                        onClick={() => setExpandedAccordion(expandedAccordion === "important_info" ? null : "important_info")}
                        className="w-full flex items-center justify-between py-2 text-left hover:text-brand-green transition-colors"
                    >
                        <span className="font-bold text-brand-dark dark:text-dark-heading text-sm">Informações importantes</span>
                        <ChevronDownIcon
                            size={18}
                            className={`text-brand-inactive-text dark:text-dark-body transition-transform duration-200 ${expandedAccordion === "important_info" ? "rotate-180" : ""}`}
                        />
                    </button>
                    <AnimatePresence initial={false}>
                        {expandedAccordion === "important_info" && (
                            <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2, ease: "easeInOut" }}
                                className="overflow-hidden"
                            >
                                <div className="pt-2 pb-1 flex flex-col gap-3">
                                    {/* Item 1 */}
                                    <button
                                        type="button"
                                        onClick={() => setShowPaymentModal(true)}
                                        className="w-full text-left py-2 px-1 hover:bg-brand-gray/50 dark:hover:bg-dark-border/30 transition-colors flex flex-col gap-0.5"
                                    >
                                        <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">Pagamento direto ao profissional</span>
                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">Entenda onde vai o seu dinheiro nesta compra</span>
                                    </button>
                                    {/* Item 2 */}
                                    <button
                                        type="button"
                                        onClick={() => setShowResponsibilityModal(true)}
                                        className="w-full text-left py-2 px-1 hover:bg-brand-gray/50 dark:hover:bg-dark-border/30 transition-colors flex flex-col gap-0.5"
                                    >
                                        <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">Quem cuida do seu pedido?</span>
                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">Entenda sobre a entrega, garantia e pós-venda</span>
                                    </button>
                                    {/* Item 3 */}
                                    <button
                                        type="button"
                                        onClick={() => setShowPoliciesModal(true)}
                                        className="w-full text-left py-2 px-1 hover:bg-brand-gray/50 dark:hover:bg-dark-border/30 transition-colors flex flex-col gap-0.5"
                                    >
                                        <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">Políticas da loja</span>
                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">Informações sobre devoluções, trocas e cancelamentos</span>
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Store (Reputation & Levels Card) */}
            <div className="mb-8 mt-4">
                {(() => {
                    const sellerAvatarImage = partner.store_avatar && !partner.store_avatar.includes("Placeholder.png") ? getR2ImageUrl(partner.store_avatar, "thumb") : null;
                    const sellerBannerFallback = sellerAvatarImage
                        ? getDefaultBannerSeeded(partner.id || partner.store_name || "Vendedor")
                        : getBannerUrlByColor(getAvatarColor(partner.store_name || "Vendedor"));
                    const sellerBannerImage = partner.banner_url && !partner.banner_url.includes("Placeholder.png")
                        ? getR2ImageUrl(partner.banner_url, "large")
                        : sellerBannerFallback;

                    return (
                        <div className="border border-brand-border rounded-2xl overflow-hidden bg-white dark:bg-dark-surface">
                            {/* Top clickable block linking to partner profile */}
                            <Link href={getStoreUrl(partner)} className="block group">
                                {/* Banner */}
                                <div className="aspect-[1400/300] w-full relative bg-gray-100 dark:bg-dark-border/50 overflow-hidden select-none">
                                    <img src={sellerBannerImage} alt={`Banner de ${partner.store_name}`} className="w-full h-full object-cover object-center" />
                                    <div className="absolute inset-0" />
                                </div>

                                {/* Profile Header */}
                                <div className="px-4 pt-0 relative flex flex-col">
                                    {/* Avatar Container overlapping the banner */}
                                    <div className="w-14 h-14 rounded-full border-2 border-white dark:border-dark-border overflow-hidden bg-white -mt-7 z-10 self-start shadow-xs">
                                        <UserProfileImage
                                            fullName={partner.store_name}
                                            imageUrl={sellerAvatarImage}
                                            className="w-full h-full object-cover"
                                        />
                                    </div>

                                    {/* Store Name and Details */}
                                    <div className="mt-2 min-w-0">
                                        <div className="flex items-center gap-1.5 justify-between">
                                            <span className="font-bold text-brand-dark dark:text-dark-heading text-base truncate">
                                                {partner.store_name}
                                            </span>
                                        </div>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5 font-medium">
                                            {partner.city} - {partner.state}
                                        </p>
                                    </div>
                                </div>
                            </Link>

                            <div className="px-4 pb-4">
                                {isWhatsappFlow ? (
                                    <div className="mt-2 pt-4 border-t border-brand-border text-center select-none">
                                        <div className="flex flex-col items-center">
                                            <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">{formattedJoinedDate}</span>
                                            <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">Cadastro</span>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        {/* Reputation & Levels Bar */}
                                        <div className="my-6 flex flex-col gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="text-base leading-none">{reputationLevel.badge}</span>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">Selo Dudit: {reputationLevel.name}</span>
                                                    <span className="text-xs text-brand-inactive-text dark:text-dark-body">Nível do vendedor baseado em reputação e vendas</span>
                                                </div>
                                            </div>

                                            {/* Horizontal segment bars */}
                                            <div className="flex gap-1 h-1.5 w-full bg-transparent rounded-full overflow-hidden mt-1 select-none">
                                                {[1, 2, 3, 4, 5].map((lvl) => (
                                                    <div
                                                        key={lvl}
                                                        className={`flex-1 h-full rounded-sm transition-all duration-300 ${reputationLevel.level >= lvl ? "bg-brand-green" : "bg-gray-200 dark:bg-dark-border"
                                                            }`}
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        {/* 3 columns metrics */}
                                        <div className="grid grid-cols-3 gap-2 pt-4 border-t border-brand-border text-center select-none">
                                            <div className="flex flex-col items-center">
                                                <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">{displayRating}</span>
                                                <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">Avaliação</span>
                                            </div>
                                            <div className="flex flex-col items-center border-x border-brand-border">
                                                <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">{partner.vendas_totais || 0}</span>
                                                <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">Vendas</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">{formattedJoinedDate}</span>
                                                <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">Cadastro</span>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })()}
            </div>

            {/* Sponsored ad below seller card */}
            <SponsoredAdDetailSlot ad={sponsoredAd} />

            {
                !(user?.id && user.id === partner.user_id) && (
                    <button
                        onClick={() => setShowReportModal(true)}
                        className="w-full mt-4 flex items-center justify-center gap-2 py-2 text-xs font-medium text-brand-inactive-text dark:text-dark-body hover:text-[#d32f2f] transition-colors"
                    >
                        <FlagIcon size={14} />
                        Comunicar algo errado
                    </button>
                )
            }
        </div>
    )

    // ─── Render ───────────────────────────────────────────────────────────────

    return (
        <>
            <ShareModal
                isOpen={showShareModal}
                onClose={() => setShowShareModal(false)}
                url={isMounted ? `${window.location.origin}${getServiceUrl(service, partner)}` : ""}
                title={service.name}
                shareMessage={`🗓️ Olha esse serviço na Dudit!\n\n*${service.name}*\nConfere aqui os detalhes:`}
                label="Link do serviço"
            />


            <AddToCollectionModal
                isOpen={showCollectionModal}
                onClose={() => setShowCollectionModal(false)}
                itemType="service"
                itemId={service.id}
            />

            <ReportModal
                isOpen={showReportModal}
                onClose={() => setShowReportModal(false)}
                targetType="service"
                targetId={service.id}
                targetName={service.name}
            />

            <VendorPaymentMethodsModal
                isOpen={showPaymentMethodsModal}
                onClose={() => setShowPaymentMethodsModal(false)}
                storeName={partner.store_name}
                paymentMethods={partner.paymentMethods}
                price={pricing.current}
                partnerId={partner.partner_id || partner.id}
                mpConnected={!!partner.mp_user_id}
                mpAcceptedPaymentMethods={partner.mp_accepted_payment_methods}
            />

            <StorePoliciesModal
                isOpen={showPoliciesModal}
                onClose={() => setShowPoliciesModal(false)}
                partnerId={partner.id}
                storeName={partner.store_name}
            />

            <DefaultModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                maxWidth="md"
                hideHeader={true}
            >
                <div className="flex flex-col relative">
                    {/* Close X Button - Desktop Only */}
                    <button
                        onClick={() => setShowPaymentModal(false)}
                        className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 flex items-center justify-center text-brand-dark dark:text-dark-heading transition-colors hidden md:flex"
                        title="Fechar"
                    >
                        <XIcon size={18} />
                    </button>
                    {/* Header with Dual Squares */}
                    <div className="h-[200px] rounded-2xl flex items-end justify-center mb-8 relative overflow-hidden bg-[#eaf7f0]">
                        <img
                            src="/images/illustrations/Pagamento.png"
                            alt="Pagamento"
                            className="w-64 h-auto object-contain transform translate-y-7"
                        />
                    </div>

                    <h4 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-4 text-center">Onde vai o seu dinheiro?</h4>
                    <div className="space-y-4 text-brand-inactive-text dark:text-dark-body text-[15px] text-center leading-relaxed">
                        <p>
                            Na Dudit, a transparência é total. Nós não processamos pagamentos diretamente e não ficamos com nenhuma comissão sobre a sua compra.
                        </p>
                        <p>
                            Isso significa que o seu dinheiro vai direto para o vendedor, seja através de facilitadores seguros (como o Mercado Pago) ou por meio do acerto que você fizer direto no balcão ou no WhatsApp. É mais lucro para quem vende e mais agilidade para quem compra!
                        </p>
                    </div>
                    <Button onClick={() => setShowPaymentModal(false)} className="w-full mt-8 h-12">Entendi</Button>
                </div>
            </DefaultModal>

            <DefaultModal
                isOpen={showResponsibilityModal}
                onClose={() => setShowResponsibilityModal(false)}
                maxWidth="md"
                hideHeader={true}
            >
                <div className="flex flex-col relative">
                    {/* Close X Button - Desktop Only */}
                    <Button
                        variant="filled"
                        onClick={() => setShowResponsibilityModal(false)}
                        className="absolute top-3 right-3 z-10 w-10 h-10 hidden md:flex"
                        title="Fechar"
                    >
                        <XIcon size={18} />
                    </Button>
                    {/* Header with Dual Squares */}
                    <div className="h-[200px] rounded-2xl flex items-end justify-center mb-8 relative overflow-hidden bg-[#eaf7f0]">
                        <img
                            src="/images/illustrations/Responsabilidade.png"
                            alt="Responsabilidade"
                            className="w-64 h-auto object-contain transform translate-y-7"
                        />
                    </div>

                    <h4 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-4 text-center">Quem cuida do seu pedido?</h4>
                    <div className="space-y-4 text-brand-inactive-text dark:text-dark-body text-[15px] text-center leading-relaxed">
                        <p>
                            A Dudit é a ponte que conecta você ao vendedor. Nós cuidamos da vitrine, da organização e do registro do seu pedido, mas a execução da venda é por conta do vendedor.
                        </p>
                        <p>
                            A responsabilidade por separar o produto, realizar a entrega, oferecer garantia e resolver trocas ou devoluções é exclusivamente do vendedor. Se tiver qualquer dúvida sobre o seu item, o melhor caminho é chamar o vendedor no WhatsApp para alinhar tudo, beleza?
                        </p>
                    </div>
                    <Button onClick={() => setShowResponsibilityModal(false)} className="w-full mt-8 h-12">Entendi</Button>
                </div>
            </DefaultModal>

            <DefaultModal
                isOpen={showAddressModal}
                onClose={() => setShowAddressModal(false)}
                title="Seus Endereços"
                maxWidth="md"
            >
                <div className="space-y-3 pb-4">
                    {userAddresses.map((address) => (
                        <div
                            key={address.id}
                            onClick={() => {
                                handleAddressSelect(address.id)
                                setShowAddressModal(false)
                            }}
                            className={`flex items-start border py-4 rounded-xl transition-all cursor-pointer ${selectedAddressId === address.id
                                ? "border-brand-green bg-green-50/30 dark:bg-green-900/10"
                                : "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface"
                                }`}
                        >
                            <div className="mt-2.5 shrink-0 px-4">
                                <RadioButton
                                    name="addressSelect"
                                    value={address.id}
                                    checked={selectedAddressId === address.id}
                                    onChange={() => {
                                        handleAddressSelect(address.id)
                                        setShowAddressModal(false)
                                    }}
                                />
                            </div>
                            <div className="flex-1 pr-4">
                                <div className="flex items-center gap-2">
                                    <p className="font-bold text-sm text-brand-dark dark:text-dark-heading">{address.street}, {address.number}</p>
                                    {address.is_default ? (
                                        <span className="text-[10px] uppercase font-bold text-brand-green bg-brand-green/10 px-1.5 py-0.5 rounded shrink-0">
                                            Padrão
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            title="Definir como endereço padrão"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                handleSetDefaultAddress(address.id)
                                            }}
                                            className="text-[11px] font-medium text-brand-green hover:underline ml-auto shrink-0"
                                        >
                                            Tornar padrão
                                        </button>
                                    )}
                                </div>
                                <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-0.5">{address.neighborhood} - {address.city}/{address.state}</p>
                                <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">CEP: {address.zip_code}</p>
                            </div>
                        </div>
                    ))}
                    <button
                        type="button"
                        onClick={() => {
                            setShowAddressModal(false)
                            setShowAddressForm(true)
                        }}
                        className="w-full py-3 border border-dashed border-brand-border dark:border-dark-border rounded-xl text-sm font-medium text-brand-dark dark:text-dark-heading transition-colors flex items-center justify-center gap-2 mt-4"
                    >
                        <PlusIcon size={16} /> Adicionar outro endereço
                    </button>
                </div>
            </DefaultModal>

            <AddressFormModal
                isOpen={showAddressForm}
                onClose={() => setShowAddressForm(false)}
                entityId={userId || ""}
                isFirstAddress={userAddresses.length === 0}
                onSaved={handleNewAddressSaved}
            />

            <MarketplaceHeader
                userProfile={userProfile}
                cartCount={cartCount}
                productName={service.name}
                onShare={() => setShowShareModal(true)}
                onFavorite={async () => {
                    if (isProductOwner) return;
                    if (!user) return router.push("/auth/login?next=" + encodeURIComponent(window.location.pathname));
                    await toggleFav(service.id, "servico");
                }}
                isFavorite={isFav(service.id, "servico")}
            />

            {isMounted && createPortal(
                <AnimatePresence>
                    {isLightboxOpen && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.98 }}
                            transition={{ duration: 0.2 }}
                            className="fixed inset-0 z-[9999] bg-black/95 flex flex-col"
                            style={{ zIndex }}
                        >
                            <div className="flex lg:hidden items-center justify-between px-6 pt-12 pb-4 shrink-0">
                                <button onClick={() => setIsLightboxOpen(false)}
                                    className="w-10 h-10 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors">
                                    <XIcon size={20} />
                                </button>
                                <span className="text-white text-sm font-semibold">
                                    {lightboxActiveImg + 1}/{galleryItems.length}
                                </span>
                                <div className="flex items-center gap-2">
                                    <button onClick={async (e) => { e.stopPropagation(); if (isProductOwner) return; if (!user) return router.push("/auth/login?next=" + encodeURIComponent(window.location.pathname)); await toggleFav(service.id, "servico") }}
                                        className="w-10 h-10 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors">
                                        <HeartIcon size={20} className={isFav(service.id, "servico") ? "fill-white" : ""} />
                                    </button>
                                    <button onClick={() => setShowShareModal(true)} className="w-10 h-10 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors">
                                        <ShareIcon size={20} />
                                    </button>
                                </div>
                            </div>

                            <div className="hidden lg:flex flex-1 min-h-0 relative">
                                <button onClick={() => setIsLightboxOpen(false)}
                                    className="absolute top-6 right-6 z-10 w-11 h-11 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors">
                                    <XIcon size={22} />
                                </button>

                                <div className="flex flex-col gap-2 w-[120px] shrink-0 overflow-y-auto px-5 py-6">
                                    {galleryItems.map((item, i: number) => (
                                        <div key={i} onClick={() => { lightboxJustOpened.current = false; setSlideDirection(i > lightboxActiveImg ? 1 : -1); setLightboxActiveImg(i) }}
                                            className={`w-full aspect-square rounded-md border-2 cursor-pointer overflow-hidden shrink-0 transition-all
                            ${lightboxActiveImg === i ? "border-white" : "border-white/20 hover:border-white/50"}`}>
                                            <img src={item.type === "video" ? (item.poster || PLACEHOLDER) : item.src} className="w-full h-full object-cover" alt={`Foto de ${service.name} em ${partner.city} - ${partner.state}`} />
                                        </div>
                                    ))}
                                </div>

                                <div className="relative flex-1 flex items-center justify-center min-w-0 p-8">
                                    <AnimatePresence mode="wait" custom={slideDirection}
                                        onExitComplete={() => { lightboxJustOpened.current = false }}>
                                        {renderGalleryItem(galleryItems[lightboxActiveImg], "max-w-full max-h-full object-contain", `Foto principal de ${service.name} em ${partner.city} - ${partner.state}`, "lightbox")}
                                    </AnimatePresence>
                                    {galleryItems.length > 1 && (
                                        <>
                                            <Button variant="filled" onClick={() => lightboxNav(-1)}
                                                className="absolute left-6 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center">
                                                <ChevronLeftIcon size={26} />
                                            </Button>
                                            <Button variant="filled" onClick={() => lightboxNav(1)}
                                                className="absolute right-6 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center">
                                                <ChevronRightIcon size={26} />
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="flex lg:hidden flex-1 min-h-0 relative items-center justify-center"
                                onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX }}
                                onTouchEnd={(e) => {
                                    const diff = e.changedTouches[0].clientX - touchStartX.current
                                    if (Math.abs(diff) > 50) {
                                        lightboxNav(diff > 0 ? -1 : 1)
                                    }
                                }}
                            >
                                <AnimatePresence mode="wait" custom={slideDirection}
                                    onExitComplete={() => { lightboxJustOpened.current = false }}>
                                    {renderGalleryItem(galleryItems[lightboxActiveImg], "max-w-full max-h-full object-contain px-4", `Foto de ${service.name} em ${partner.city} - ${partner.state}`, "lightbox")}
                                </AnimatePresence>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="min-h-screen bg-white dark:bg-dark-background lg:pt-[50px] font-sans flex flex-col"
            >
                <div className="container mx-auto px-4 max-w-[1400px] lg:mt-6 mb-6 flex-grow pb-28 lg:pb-12 pt-4 lg:pt-[50px]">
                    {/* Breadcrumb */}
                    <div className="hidden lg:flex items-center gap-2 text-sm text-brand-inactive-text dark:text-dark-body mb-8">
                        {partner.city && partner.state && (
                            <>
                                <Link href={`/explorar/${formatCityStateSlug(partner.city, partner.state)}`} prefetch={false} className="hover:text-brand-dark dark:text-dark-heading transition-colors">
                                    {partner.city} - {partner.state}
                                </Link>
                                <ChevronRightIcon size={10} />
                            </>
                        )}
                        <Link href={`/explorar/${formatCityStateSlug(partner.city, partner.state)}?type=servicos`} prefetch={false} className="hover:text-brand-dark dark:text-dark-heading transition-colors">
                            Serviços
                        </Link>
                        <ChevronRightIcon size={10} />
                        {service.marketplace_category?.parent?.name || service.marketplace_category?.name ? (
                            <>
                                <Link href={`/explorar/${formatCityStateSlug(partner.city, partner.state)}/${createCategorySlug(service.marketplace_category.parent?.name || service.marketplace_category.name)}?type=servicos`} prefetch={false} className="hover:text-brand-dark dark:text-dark-heading transition-colors">
                                    {service.marketplace_category.parent?.name || service.marketplace_category.name}
                                </Link>
                                <ChevronRightIcon size={10} />
                            </>
                        ) : service.service_categories?.name && !service.marketplace_category ? (
                            <>
                                <Link href={`/explorar/${formatCityStateSlug(partner.city, partner.state)}/${createCategorySlug(service.service_categories.name)}?type=servicos`} prefetch={false} className="hover:text-brand-dark dark:text-dark-heading transition-colors">
                                    {service.service_categories.name}
                                </Link>
                                <ChevronRightIcon size={10} />
                            </>
                        ) : null}
                        <span className="text-brand-inactive-text dark:text-dark-body truncate max-w-[300px]">{service.name}</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12">
                        {/* ── Left Column: Gallery + Description ── */}
                        <div className="lg:col-span-8">
                            {/* Gallery */}
                            <div className="flex gap-3 mb-6">
                                <div className="hidden lg:flex flex-col gap-2 w-[70px] shrink-0">
                                    {galleryItems.map((item, i: number) => (
                                        <div key={i} onClick={() => goToImage(i)}
                                            className={`w-full aspect-square rounded-md border cursor-pointer overflow-hidden transition-all
                        ${activeImgIndex === i ? "border-brand-green ring-1 ring-brand-green" : "border-brand-border hover:border-brand-border"}`}>
                                            <img src={item.type === "video" ? (item.poster || PLACEHOLDER) : item.src} className="w-full h-full object-cover" alt={`Foto de ${service.name} em ${partner.city}`} loading="lazy" decoding="async" />
                                        </div>
                                    ))}
                                </div>

                                <div className="flex-1 min-w-0 flex items-start gap-2 lg:gap-4">
                                    {/* Gallery navigation + image (centered vertically) */}
                                    <div className="flex-1 min-w-0 flex items-center gap-2 lg:gap-4">
                                        <div className="hidden lg:flex w-10 shrink-0 items-center justify-center">
                                            {galleryItems.length > 1 && (
                                                <button onClick={goToPrev} className="w-10 h-10 bg-white rounded-full flex items-center justify-center border border-brand-border hover:bg-brand-gray dark:hover:bg-dark-border/50 transition-colors shadow-sm">
                                                    <ChevronLeftIcon size={20} className="text-brand-dark" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="relative flex-1 min-w-0">
                                            <div className="hidden lg:block" style={{ paddingBottom: "100%", position: "relative" }}>
                                                <div
                                                    ref={galleryContainerRef}
                                                    className="absolute inset-0 bg-brand-gray dark:bg-dark-border/30 overflow-hidden rounded-2xl cursor-zoom-in"
                                                    onClick={() => openLightbox(activeImgIndex)}
                                                    onMouseMove={(e) => {
                                                        const { left, top, width, height } = galleryContainerRef.current!.getBoundingClientRect()
                                                        zoomOriginX.set(((e.clientX - left) / width) * 100)
                                                        zoomOriginY.set(((e.clientY - top) / height) * 100)
                                                        zoomScale.set(2.2)
                                                    }}
                                                    onMouseLeave={() => zoomScale.set(1)}
                                                >
                                                    <AnimatePresence mode="popLayout" custom={slideDirection}>
                                                        {galleryItems[activeImgIndex]?.type === "image" ? (
                                                            <motion.img
                                                                key={activeImgIndex}
                                                                src={galleryItems[activeImgIndex].src}
                                                                fetchPriority="high"
                                                                decoding="async"
                                                                className="absolute inset-0 w-full h-full object-contain cursor-pointer"
                                                                alt={`Foto de ${service.name} em ${partner.city} - ${partner.state}`}
                                                                custom={slideDirection}
                                                                variants={slideVariants}
                                                                initial="enter"
                                                                animate="center"
                                                                exit="exit"
                                                                transition={{ duration: 0.2 }}
                                                                style={{ transformOrigin, scale: smoothScale }}
                                                            />
                                                        ) : renderGalleryItem(galleryItems[activeImgIndex], "absolute inset-0 w-full h-full object-contain", `Vídeo de ${service.name}`)}
                                                    </AnimatePresence>
                                                </div>
                                            </div>

                                            <div className="lg:hidden relative bg-white dark:bg-dark-surface rounded-xl overflow-hidden cursor-pointer" style={{ aspectRatio: "1/1" }} onClick={() => openLightbox(activeImgIndex)}>
                                                <AnimatePresence mode="wait" custom={slideDirection}>
                                                    {renderGalleryItem(galleryItems[activeImgIndex], "absolute inset-0 w-full h-full object-contain", `Foto de ${service.name} em ${partner.city} - ${partner.state}`)}
                                                </AnimatePresence>
                                            </div>
                                        </div>

                                        {/* Desktop Actions Column (top) + Next Button */}
                                        <div className="hidden lg:flex flex-col items-center gap-3 shrink-0 self-stretch">
                                            {/* Action buttons at top */}
                                            <div className="flex flex-col items-center gap-2">
                                                {(() => {
                                                    const isFavService = isFav(service.id, "servico")
                                                    return (
                                                        <Button variant="outline" size="icon" className="w-10 h-10"
                                                            onClick={async (e) => { e.stopPropagation(); if (isProductOwner) return; if (!user) return router.push("/auth/login?next=" + encodeURIComponent(window.location.pathname)); await toggleFav(service.id, "servico") }}
                                                            title={isFavService ? "Remover dos favoritos" : "Adicionar aos favoritos"}>
                                                            <HeartIcon size={20} className={isFavService ? "text-brand-green fill-brand-green" : "text-brand-green"} />
                                                        </Button>
                                                    )
                                                })()}

                                                <Button variant="outline" size="icon" onClick={() => setShowShareModal(true)} className="w-10 h-10" title="Compartilhar">
                                                    <ShareIcon size={18} className="text-brand-green" />
                                                </Button>
                                                <Button variant="outline" size="icon" onClick={() => { if (!user) return router.push("/auth/login?next=" + encodeURIComponent(window.location.pathname)); setShowCollectionModal(true) }} className="w-10 h-10 flex items-center justify-center" title="Adicionar à coleção">
                                                    <PlusIcon size={18} className="text-brand-green" />
                                                </Button>
                                            </div>

                                            {/* Next Button centered vertically in remaining space */}
                                            <div className="flex-1 flex items-center">
                                                {galleryItems.length > 1 && (
                                                    <Button variant="filled" onClick={goToNext} className="w-10 h-10 flex items-center justify-center">
                                                        <ChevronRightIcon size={20} className="text-brand-dark dark:text-dark-heading" />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Mobile booking panel */}
                            <div className="lg:hidden mb-6">{BookingPanel}</div>

                            {/* Description */}
                            {service.description && (
                                <FormSection title="Descrição" className="mb-8">
                                    <div className={`relative ${!isDescriptionExpanded ? "max-h-[150px] overflow-hidden" : ""}`}>
                                        <div
                                            className="rich-text-content"
                                            dangerouslySetInnerHTML={{ __html: sanitizeRichText(service.description) }}
                                        />
                                        {!isDescriptionExpanded && service.description.length > 200 && (
                                            <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white to-transparent dark:from-gray-900 dark:to-transparent" />
                                        )}
                                    </div>
                                    {service.description.length > 200 && (
                                        <button onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                                            className="flex items-center gap-1 text-brand-green font-bold text-sm mt-3 hover:underline">
                                            {isDescriptionExpanded ? "Ver menos" : "Ver mais"}
                                        </button>
                                    )}
                                </FormSection>
                            )}

                            {/* Detalhes */}
                            {(() => {
                                const detailsList: Array<{
                                    key: string
                                    label: string
                                    value: React.ReactNode
                                    icon: any
                                }> = []

                                if (service.category) {
                                    detailsList.push({
                                        key: "category",
                                        label: "Categoria",
                                        value: service.category,
                                        icon: TagIcon,
                                    })
                                }

                                if (service.warranty) {
                                    detailsList.push({
                                        key: "warranty",
                                        label: "Garantia",
                                        value: service.warranty,
                                        icon: ShieldIcon,
                                    })
                                }

                                if (detailsList.length === 0) return null

                                return (
                                    <div className="mb-10">
                                        <FormSection title="Detalhes" hasSeparator>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-4 gap-x-6 pt-2">
                                                {detailsList.map((detail) => (
                                                    <ListItem
                                                        key={detail.key}
                                                        icon={detail.icon}
                                                        title={<span className="text-xs text-brand-inactive-text dark:text-dark-body font-normal">{detail.label}</span>}
                                                        description={<span className="text-sm font-semibold text-brand-dark dark:text-dark-heading line-clamp-2">{detail.value}</span>}
                                                        className="!border-none !bg-transparent !p-0 !shadow-none hover:!bg-transparent hover:!border-none !cursor-default"
                                                    />
                                                ))}
                                            </div>
                                        </FormSection>
                                    </div>
                                )
                            })()}

                            {/* Technical specs */}
                            {specifications.length > 0 && (
                                <FormSection title="Especificações" hasSeparator>
                                    <div className="border border-brand-border dark:border-dark-border rounded-xl overflow-hidden">
                                        {specifications.map((spec, i) => (
                                            <div
                                                key={i}
                                                className={`flex justify-between items-center px-4 py-3 gap-4 ${i % 2 === 0 ? "bg-brand-gray dark:bg-dark-border/50" : "bg-white dark:bg-dark-surface"
                                                    } ${i < specifications.length - 1 ? "border-b border-brand-border dark:border-dark-border" : ""}`}
                                            >
                                                <span className="text-sm text-brand-inactive-text dark:text-dark-body font-medium break-words">
                                                    {spec.name}
                                                </span>
                                                <span className="text-sm text-brand-dark dark:text-dark-heading font-semibold text-right break-words">
                                                    {spec.value}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </FormSection>
                            )}

                            {/* Reviews */}
                            {reviews.length > 0 && (
                                <FormSection title="Avaliações do serviço" hasSeparator>
                                    <ReviewsSection reviews={reviews} />
                                </FormSection>
                            )}
                        </div>

                        {/* ── Right Column: Booking Panel (Desktop) ── */}
                        <div className="hidden lg:block lg:col-span-4 relative">
                            {BookingPanel}
                        </div>
                    </div>

                    {/* Mobile bottom bar */}
                    <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-dark-surface border-t dark:border-dark-border p-4 z-50 flex gap-2 lg:hidden shadow-lg">
                        {!showPrice ? (
                            (() => {
                                const cleanPhone = partner.phone ? partner.phone.replace(/\D/g, "") : ""
                                const formattedPhone = cleanPhone.startsWith("55") ? cleanPhone : cleanPhone.length >= 10 ? `55${cleanPhone}` : cleanPhone
                                const whatsappMsg = encodeURIComponent(`Olá! Vi o serviço "${service.name}" na Dudit e gostaria de saber o preço.`)
                                const whatsappUrl = `https://wa.me/${formattedPhone}?text=${whatsappMsg}`
                                return (
                                    <a
                                        href={whatsappUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex-grow h-12 flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-full transition-colors text-sm"
                                    >
                                        <WhatsappIcon size={20} className="fill-white" />
                                        Consultar preço
                                    </a>
                                )
                            })()
                        ) : isStartingAt ? (
                            <>
                                <div className="flex-1 flex flex-col justify-center min-w-0">
                                    <span className="text-base font-bold text-brand-dark dark:text-dark-heading leading-tight truncate">
                                        {pricePrefix}{formatCurrency(pricing.bestPrice || pricing.current)}
                                    </span>
                                    <span className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
                                        {billingSuffix ? `por ${billingSuffix.replace("/", "").trim()}` : "Sob medida"}
                                    </span>
                                </div>
                                <Button
                                    className="flex-1 rounded-full min-w-[140px] h-11 text-xs sm:text-sm font-bold"
                                    onClick={handleRequestQuoteClick}
                                >
                                    Solicitar orçamento
                                </Button>
                            </>
                        ) : !bookingOpen ? (
                            <div className="flex-1 min-w-0">
                                {appointmentsWhatsAppUrl ? (
                                    <a
                                        href={appointmentsWhatsAppUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full h-11 flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-full transition-colors text-xs sm:text-sm"
                                    >
                                        <WhatsappIcon size={18} className="fill-white" />
                                        Agendar pelo WhatsApp
                                    </a>
                                ) : (
                                    <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                                        Agendamento disponível somente pelo WhatsApp do vendedor.
                                    </span>
                                )}
                            </div>
                        ) : isGuestWhatsAppBooking && appointmentsWhatsAppUrl ? (
                            <>
                                <Button
                                    variant="outline"
                                    className="rounded-full px-3 text-xs shrink-0"
                                    onClick={handleBookNowCheckout}
                                >
                                    Entrar
                                </Button>
                                <a
                                    href={appointmentsWhatsAppUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 h-11 flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold rounded-full transition-colors text-xs sm:text-sm"
                                >
                                    <WhatsappIcon size={18} className="fill-white" />
                                    Agendar no WhatsApp
                                </a>
                            </>
                        ) : (
                            <>
                                <div className="flex-1 flex flex-col justify-center min-w-0">
                                    <span className="text-lg font-bold text-brand-dark dark:text-dark-heading leading-none">
                                        {formatCurrency(pricing.pixDiscountPercent > 0 ? pricing.current * (1 - pricing.pixDiscountPercent / 100) : pricing.current)}
                                    </span>
                                    <span className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
                                        {pricing.pixDiscountPercent > 0 ? "no Pix" : formatDuration(durationMinutes)}
                                    </span>
                                </div>
                                <>
                                    <Button
                                        variant="outline"
                                        className="rounded-full px-3"
                                        disabled={!selectedTime || isBooking || partner.isShowcaseActive === false || isClosedAndBlocking}
                                        onClick={handleAddBookingToCart}
                                    >
                                        Sacola
                                    </Button>
                                    <Button
                                        className="flex-1 rounded-full min-w-[120px]"
                                        disabled={!selectedTime || isBooking || partner.isShowcaseActive === false || isClosedAndBlocking}
                                        onClick={handleBookNowCheckout}
                                    >
                                        {partner.isShowcaseActive === false ? "Vitrine Inativa" : isClosedAndBlocking ? "Loja Fechada" : isBooking ? "..." : "Reservar"}
                                    </Button>
                                </>
                            </>
                        )}
                    </div>

                    {/* Request Quote Modal */}
                    <RequestQuoteModal
                        isOpen={showRequestQuoteModal}
                        onClose={() => setShowRequestQuoteModal(false)}
                        service={service}
                        partner={partner}
                        userProfile={userProfile}
                    />
                </div>
            </motion.div >
        </>
    )
}
