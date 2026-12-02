"use client"

import React, { useState, useCallback, useEffect, useMemo } from "react"
import dynamic from "next/dynamic"
import { HorizontalCarousel } from "./shared-components"
import { CommunityVideoCard } from "./CommunityVideoCard"
import {
  getUserInterestSummary,
  rankCommunityVideosForUser,
  USER_INTERESTS_UPDATED_EVENT,
  type UserInterestSummary,
} from "@/lib/marketplace/user-interests"

const VideoModal = dynamic(
  () => import("./VideoModal").then((m) => m.VideoModal),
  { ssr: false }
)

interface CommunityVideosCarouselProps {
  videos: any[]
  title?: string
}

export function CommunityVideosCarousel({
  videos,
  title = "Vídeos da comunidade",
}: CommunityVideosCarouselProps) {
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null)
  const [videoDataCache, setVideoDataCache] = useState<Map<string, any>>(new Map())
  const [interestSummary, setInterestSummary] = useState<UserInterestSummary | null>(null)

  useEffect(() => {
    const refresh = () => setInterestSummary(getUserInterestSummary())
    refresh()
    window.addEventListener(USER_INTERESTS_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(USER_INTERESTS_UPDATED_EVENT, refresh)
  }, [])

  const orderedVideos = useMemo(() => {
    if (!interestSummary || !interestSummary.hasSignals) return videos
    return rankCommunityVideosForUser(videos, interestSummary)
  }, [videos, interestSummary])

  const selectedVideo = selectedVideoId ? videoDataCache.get(selectedVideoId) || orderedVideos.find(v => v.id === selectedVideoId) || null : null

  const handleOpen = useCallback((videoId: string) => {
    const video = orderedVideos.find(v => v.id === videoId)
    if (video) {
      setVideoDataCache(prev => new Map(prev).set(videoId, video))
    }
    setSelectedVideoId(videoId)
  }, [orderedVideos])

  const handleClose = useCallback(() => {
    setSelectedVideoId(null)
  }, [])

  if (!orderedVideos || orderedVideos.length === 0) return null

  return (
    <>
      <HorizontalCarousel
        title={title}
        items={orderedVideos}
        itemWidthClass="w-[170px]"
        renderItem={(video: any) => (
          <CommunityVideoCard
            video={video}
            onOpen={handleOpen}
          />
        )}
      />
      <VideoModal
        video={selectedVideo}
        isOpen={!!selectedVideoId}
        onClose={handleClose}
      />
    </>
  )
}
