"use client"

import React, { memo, useState, useEffect, useMemo, useRef, useCallback } from "react"
import { DefaultModal, ListItem, Input, RadioButton, Button, IconPlaceholder, InfoCard } from "@/components/reusable"
import { MapPin, Check, ChevronDown, Globe } from "lucide-react"
import { SearchIcon, XIcon } from "@/lib/icons"
import { getCitiesData } from "@/lib/data/cities-loader"
import { resolveCityAccentBatch } from "@/app/actions/marketplace/search"
import { ESTADO_MAP, COMMON_CITY_ACCENTS } from "./explorar-constants"
import { trackExplicitDemandAction } from "@/app/actions/admin/analytics"
import { trackEvent } from "@/lib/analytics"

function getStateFromCitySlug(citySlug: string | null | undefined): string {
    if (!citySlug || citySlug === "brasil") return "brasil"
    if (citySlug.startsWith("estado-")) return citySlug.replace("estado-", "").toLowerCase()
    const parts = citySlug.split("-")
    const uf = parts.pop()?.toLowerCase() || ""
    return uf.length === 2 ? uf : "brasil"
}

interface ExplorarCityModalProps {
    isOpen: boolean
    onClose: () => void
    selectedCitySlug: string | null
    formatCitySlug: (slug: string | null) => string
    onSelectCity: (citySlug: string | null) => void
    onRequestLocation: () => void
    onLoginClick: () => void
    isLoggedIn: boolean
    onAccentsResolved?: (resolved: Record<string, string>) => void
}

export const ExplorarCityModal = memo(function ExplorarCityModal({
    isOpen,
    onClose,
    selectedCitySlug,
    formatCitySlug,
    onSelectCity,
    onRequestLocation,
    onLoginClick,
    isLoggedIn,
    onAccentsResolved,
}: ExplorarCityModalProps) {
    const [showStateDropdown, setShowStateDropdown] = useState(false)
    const [selectedStateFilter, setSelectedStateFilter] = useState<string>(() => getStateFromCitySlug(selectedCitySlug))
    const [visitorSearchQuery, setVisitorSearchQuery] = useState("")
    const [citiesList, setCitiesList] = useState<string[]>([])
    const [isIpLoading, setIsIpLoading] = useState(false)
    const [isLocationLoading, setIsLocationLoading] = useState(false)
    const [locationError, setLocationError] = useState<string | null>(null)
    const stateDropdownRef = useRef<HTMLDivElement>(null)
    const cityAccentFetchDoneRef = useRef(false)

    // Load cities data when modal opens
    useEffect(() => {
        if (isOpen) {
            setSelectedStateFilter(getStateFromCitySlug(selectedCitySlug))
            getCitiesData().then((cities) => {
                setCitiesList(cities)
                if (!cityAccentFetchDoneRef.current) {
                    cityAccentFetchDoneRef.current = true
                    resolveCityAccentBatch(cities.slice(0, 200)).then((resolved) => {
                        if (Object.keys(resolved).length > 0) {
                            onAccentsResolved?.(resolved)
                        }
                    }).catch(() => { })
                }
            }).catch(() => { })
        } else {
            setShowStateDropdown(false)
            setVisitorSearchQuery("")
            setLocationError(null)
        }
    }, [isOpen, selectedCitySlug, onAccentsResolved])

    // Close dropdown on outside click
    useEffect(() => {
        if (!showStateDropdown) return
        const handleClickOutside = (e: MouseEvent) => {
            if (stateDropdownRef.current && !stateDropdownRef.current.contains(e.target as Node)) {
                setShowStateDropdown(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [showStateDropdown])

    // Filter cities based on search query and selected state
    const filteredCities = useMemo(() => {
        if (!visitorSearchQuery) return []
        const q = visitorSearchQuery
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[-\s]+/g, " ")
            .trim()
        return citiesList
            .filter((slug: string) => {
                if (selectedStateFilter !== "brasil") {
                    const cityState = slug.split("-").pop()?.toLowerCase()
                    if (cityState !== selectedStateFilter) return false
                }
                const norm = slug
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[-\s]+/g, " ")
                return norm.includes(q)
            })
            .slice(0, 10)
    }, [visitorSearchQuery, citiesList, selectedStateFilter])

    // Handle city selection
    const handleSelectCitySlug = useCallback((slug: string) => {
        onSelectCity(slug)
        onClose()
    }, [onSelectCity, onClose])

    // Handle "Usar minha localização" - mirrors MarketplaceHeader's requestLocation
    const requestLocation = useCallback(async () => {
        setIsLocationLoading(true)
        setLocationError(null)
        try {
            // This will trigger the geolocation flow in the parent
            onRequestLocation()
        } catch (err) {
            setLocationError("Não foi possível obter sua localização. Tente novamente ou selecione sua cidade manualmente.")
        } finally {
            setIsLocationLoading(false)
            onClose()
        }
    }, [onRequestLocation])

    // Format city slug for display - mirrors MarketplaceHeader's formatCitySlugForDisplay
    const formatCitySlugForDisplay = (slug: string): string => {
        if (!slug) return ""
        if (slug === "brasil") return "Brasil"
        if (slug.startsWith("estado-")) {
            const uf = slug.replace("estado-", "").toLowerCase()
            return ESTADO_MAP[uf] || uf.toUpperCase()
        }
        const parts = slug.split("-")
        const state = parts.pop()?.toUpperCase() || ""
        const cityKey = parts.join("-")

        let city = COMMON_CITY_ACCENTS[cityKey]
        if (!city) {
            city = parts
                .map((p) => {
                    if (p === "sao") return "São"
                    if (p === "joao") return "João"
                    if (p === "rio") return "Rio"
                    return p.charAt(0).toUpperCase() + p.slice(1)
                })
                .join(" ")
        }
        return state ? `${city} - ${state}` : city
    }

    if (!isOpen) return null

    return (
        <DefaultModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="md"
            hideHeader={true}
        >
            <div className="flex flex-col relative">
                {/* Close X Button - Desktop Only */}
                <button
                    onClick={onClose}
                    className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 flex items-center justify-center text-brand-dark dark:text-dark-heading transition-colors hidden md:flex"
                    title="Fechar"
                >
                    <XIcon size={18} />
                </button>

                {/* Header with Dual Squares */}
                <div className="h-[200px] rounded-2xl flex items-end justify-center mb-8 relative overflow-hidden bg-[#eaf7f0]">
                    <img
                        src="/images/mascots/OndeVoceEsta.png"
                        alt="Onde você está?"
                        className="w-64 h-auto object-contain transform translate-y-7"
                    />
                </div>

                <h4 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-4 text-center">Onde você está?</h4>
                <p className="text-brand-inactive-text text-[15px] text-center mb-6 leading-relaxed dark:text-dark-body">
                    Informe sua cidade para ver os produtos, vitrines e serviços pertinho de você.
                </p>

                <div className="space-y-4">
                    {/* Location scope selector: Brasil / Estado */}
                    <div className="relative" ref={stateDropdownRef}>
                        <button
                            onClick={() => setShowStateDropdown(!showStateDropdown)}
                            className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20 rounded-lg border border-brand-border dark:border-dark-border"
                        >
                            <span className="flex items-center gap-3">
                                {selectedStateFilter === "brasil" ? (
                                    <Globe className="w-4 h-4 text-brand-green" />
                                ) : (
                                    <MapPin className="w-4 h-4 text-brand-green" />
                                )}
                                <span>
                                    {selectedStateFilter === "brasil" ? "Brasil" : ESTADO_MAP[selectedStateFilter] || selectedStateFilter.toUpperCase()}
                                </span>
                            </span>
                            <ChevronDown className={`w-4 h-4 text-brand-inactive-text transition-transform ${showStateDropdown ? 'rotate-180' : ''}`} />
                        </button>

                        {showStateDropdown && (
                            <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-dark-border">
                                <button
                                    onClick={() => {
                                        setSelectedStateFilter("brasil")
                                        setShowStateDropdown(false)
                                        setVisitorSearchQuery("")
                                        handleSelectCitySlug("brasil")
                                    }}
                                    className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20"
                                >
                                    <Globe className="w-4 h-4 text-brand-green" />
                                    <span>Brasil (todos os estados)</span>
                                    {selectedStateFilter === "brasil" && <Check className="w-4 h-4 text-brand-green ml-auto" />}
                                </button>
                                {Object.entries(ESTADO_MAP).map(([uf, name]) => (
                                    <button
                                        key={uf}
                                        onClick={() => {
                                            setSelectedStateFilter(uf)
                                            setShowStateDropdown(false)
                                            setVisitorSearchQuery("")
                                            handleSelectCitySlug(`estado-${uf}`)
                                        }}
                                        className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20"
                                    >
                                        <span className="flex items-center gap-3">
                                            <MapPin className="w-4 h-4 text-brand-green" />
                                            {name}
                                        </span>
                                        {selectedStateFilter === uf && <Check className="w-4 h-4 text-brand-green" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* City search - filters by selected state */}
                    <div className="relative pt-2">
                        <Input
                            placeholder={selectedStateFilter === "brasil" ? "Buscar cidade... (ex: São Paulo, Bauru)" : `Buscar cidade em ${ESTADO_MAP[selectedStateFilter] || selectedStateFilter.toUpperCase()}...`}
                            value={visitorSearchQuery}
                            onChange={(e) => setVisitorSearchQuery(e.target.value)}
                            className="h-[42px] w-full"
                            variant="full-rounded"
                            prefix={<SearchIcon size={18} className="text-brand-inactive-text shrink-0" />}
                        />
                        {filteredCities.length > 0 && (
                            <div className="flex flex-col gap-1 border-t pt-2">
                                {filteredCities.map((slug) => (
                                    <button
                                        key={slug}
                                        onClick={() => handleSelectCitySlug(slug)}
                                        className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading"
                                    >
                                        <span>{formatCitySlugForDisplay(slug)}</span>
                                        {selectedCitySlug === slug && <Check className="w-4 h-4 text-brand-green" />}
                                    </button>
                                ))}
                            </div>
                        )}
                        {visitorSearchQuery.trim().length >= 2 && filteredCities.length === 0 && citiesList.length > 0 && (
                            <p className="text-center text-xs text-brand-inactive-text py-3">
                                Nenhuma cidade encontrada{selectedStateFilter !== "brasil" ? ` em ${ESTADO_MAP[selectedStateFilter]}` : ""}
                            </p>
                        )}
                    </div>
                </div>

                <Button
                    onClick={requestLocation}
                    disabled={isIpLoading || isLocationLoading}
                    variant="outline"
                    className="w-full mt-4"
                >
                    <MapPin className="w-4 h-4" />
                    <span>{isLocationLoading ? "Localizando..." : "Usar minha localização"}</span>
                </Button>

                {locationError && (
                    <InfoCard className="mt-2" message={locationError} color="red"></InfoCard>
                )}

                {/* Account / saved addresses footer */}
                {isLoggedIn ? (
                    <div className="text-center mt-6 pt-4 border-t border-brand-border dark:border-dark-border">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                            Para cálculo de frete e entrega, use seus endereços salvos ou informe um CEP no produto.
                        </p>
                        <Button
                            onClick={() => {
                                onClose()
                                onLoginClick() // This should navigate to /perfil?tab=enderecos
                            }}
                            variant="link"
                            className="text-sm mt-1 inline-block"
                        >
                            Gerenciar meus endereços
                        </Button>
                    </div>
                ) : (
                    <div className="text-center mt-8 pt-5 border-t border-brand-border dark:border-dark-border">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                            Já tem uma conta cadastrada com endereço salvo?
                        </p>
                        <Button
                            onClick={() => {
                                onClose()
                                onLoginClick()
                            }}
                            variant="link"
                            className="text-sm mt-1 inline-block"
                        >
                            Entrar na minha conta
                        </Button>
                    </div>
                )}
            </div>
        </DefaultModal>
    )
})

interface ExplorarDemandModalProps {
    isOpen: boolean
    onClose: () => void
    defaultTerm: string
    defaultType: "comprar" | "contratar" | "loja"
    selectedCitySlug: string | null
}

export const ExplorarDemandModal = memo(function ExplorarDemandModal({
    isOpen,
    onClose,
    defaultTerm,
    defaultType,
    selectedCitySlug,
}: ExplorarDemandModalProps) {
    const [selectedDemandType, setSelectedDemandType] = useState<string>(defaultType)
    const [demandTerm, setDemandTerm] = useState(defaultTerm)
    const [isSubmittingDemand, setIsSubmittingDemand] = useState(false)
    const [isThankYouOpen, setIsThankYouOpen] = useState(false)
    const isSubmittingDemandRef = useRef(false)

    useEffect(() => {
        if (!isOpen) return
        setDemandTerm(defaultTerm)
        setSelectedDemandType(defaultType)
    }, [isOpen, defaultTerm, defaultType])

    const handleSubmitDemand = useCallback(async () => {
        const term = demandTerm.trim()
        if (!term || isSubmittingDemandRef.current) return

        isSubmittingDemandRef.current = true
        setIsSubmittingDemand(true)
        const demandTypeLabels: Record<string, string> = {
            comprar: "Quero comprar",
            contratar: "Quero contratar",
            loja: "Quero encontrar loja",
            encontrar: "Quero encontrar loja",
        }

        try {
            await trackExplicitDemandAction(
                demandTypeLabels[selectedDemandType] || "Quero comprar",
                term,
                selectedCitySlug || undefined
            )
            trackEvent("search_zero_results", {
                term,
                demand_type: demandTypeLabels[selectedDemandType] || "Quero comprar",
                city: selectedCitySlug,
            })
            setDemandTerm("")
            onClose()
            setIsThankYouOpen(true)
        } catch (err) {
            console.error("[DEMAND_SUBMIT] Erro ao enviar demanda:", err)
        } finally {
            setIsSubmittingDemand(false)
            setTimeout(() => {
                isSubmittingDemandRef.current = false
            }, 800)
        }
    }, [demandTerm, selectedDemandType, selectedCitySlug, onClose])

    return (
        <>
            {isOpen && (
                <DefaultModal
                    isOpen={isOpen}
                    onClose={onClose}
                    title="O que você está procurando?"
                    maxWidth="md"
                >
                    <div className="flex flex-col gap-4 py-2">
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                            Selecione o tipo de demanda e digite o que precisa. Vamos tentar encontrar alguém que possa ajudar!
                        </p>

                        <div className="flex flex-col gap-2.5">
                            <ListItem
                                title="Quero comprar"
                                description="Produtos, peças, eletrônicos, roupas ou itens físicos"
                                className={`p-3.5 transition-all cursor-pointer ${selectedDemandType === "comprar"
                                    ? "border-brand-green"
                                    : ""
                                    }`}
                                onClick={() => setSelectedDemandType("comprar")}
                                right={
                                    <RadioButton
                                        name="demandType"
                                        value="comprar"
                                        checked={selectedDemandType === "comprar"}
                                        onChange={() => setSelectedDemandType("comprar")}
                                    />
                                }
                            />

                            <ListItem
                                title="Quero contratar"
                                description="Serviços, profissionais, reformas, assistências ou diárias"
                                className={`p-3.5 transition-all cursor-pointer ${selectedDemandType === "contratar"
                                    ? "border-brand-green ring-1 ring-brand-green bg-green-50/20 dark:bg-green-950/20"
                                    : ""
                                    }`}
                                onClick={() => setSelectedDemandType("contratar")}
                                right={
                                    <RadioButton
                                        name="demandType"
                                        value="contratar"
                                        checked={selectedDemandType === "contratar"}
                                        onChange={() => setSelectedDemandType("contratar")}
                                    />
                                }
                            />

                            <ListItem
                                title="Quero encontrar loja ou empresa"
                                description="Estabelecimentos comerciais, empresas locais ou pontos de atendimento"
                                className={`p-3.5 transition-all cursor-pointer ${selectedDemandType === "loja" || selectedDemandType === "encontrar"
                                    ? "border-brand-green ring-1 ring-brand-green bg-green-50/20 dark:bg-green-950/20"
                                    : ""
                                    }`}
                                onClick={() => setSelectedDemandType("loja")}
                                right={
                                    <RadioButton
                                        name="demandType"
                                        value="loja"
                                        checked={selectedDemandType === "loja" || selectedDemandType === "encontrar"}
                                        onChange={() => setSelectedDemandType("loja")}
                                    />
                                }
                            />
                        </div>

                        <div className="pt-1">
                            <Input
                                label="O que você precisa?"
                                placeholder={
                                    selectedDemandType === "comprar"
                                        ? "Ex: pneu goodyear, notebook dell, camiseta..."
                                        : selectedDemandType === "contratar"
                                            ? "Ex: encanador, eletricista, fotógrafo..."
                                            : "Ex: conserto de ar condicionado, autopeças, pet shop..."
                                }
                                value={demandTerm}
                                onChange={(e) => setDemandTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !isSubmittingDemand && demandTerm.trim()) {
                                        e.preventDefault()
                                        handleSubmitDemand()
                                    }
                                }}
                                disabled={isSubmittingDemand}
                                autoFocus
                            />
                        </div>

                        <Button
                            variant="default"
                            className="w-full font-bold"
                            onClick={handleSubmitDemand}
                            disabled={!demandTerm.trim() || isSubmittingDemand}
                            isLoading={isSubmittingDemand}
                        >
                            {isSubmittingDemand ? "Enviando..." : "Enviar"}
                        </Button>
                    </div>
                </DefaultModal>
            )}

            {isThankYouOpen && (
                <DefaultModal
                    isOpen={isThankYouOpen}
                    onClose={() => setIsThankYouOpen(false)}
                    title=""
                    maxWidth="sm"
                    hideHeader
                >
                    <IconPlaceholder
                        placeholderType="image"
                        imageSrc="/images/mascots/Feedback.png"
                        imageAlt="Obrigado pelo seu feedback!"
                        title="Obrigado!"
                        subtitle="Recebemos sua demanda! Vamos tentar encontrar alguém que possa te ajudar com isso. Fique de olho nas novidades da Dudit!"
                        itemButton={{
                            text: "Entendido",
                            action: () => setIsThankYouOpen(false),
                            variant: "default"
                        }}
                    />
                </DefaultModal>
            )}
        </>
    )
})
