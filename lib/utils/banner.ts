export const DEFAULT_BANNERS = [
    '/images/banners/default/Blue.png',
    '/images/banners/default/Gray.png',
    '/images/banners/default/Orange.png',
    '/images/banners/default/Pink.png',
    '/images/banners/default/Purple.png',
    '/images/banners/default/Red.png',
    '/images/banners/default/Green.png',
]

export const getRandomDefaultBanner = () => {
    return DEFAULT_BANNERS[Math.floor(Math.random() * DEFAULT_BANNERS.length)]
}

export const getDefaultBannerSeeded = (seed: string | number) => {
    const str = String(seed)
    let hash = 0
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0
    }
    return DEFAULT_BANNERS[Math.abs(hash) % DEFAULT_BANNERS.length]
}
