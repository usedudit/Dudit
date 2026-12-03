import { FadeIn } from "@/components/animations/FadeIn"
import { requireAdmin } from "@/lib/auth/admin-authorization"
import { getCurrentUser } from "@/lib/auth/server-user"
import { createClient } from "@/lib/supabase/server"
import { adminGetReferralsOverviewAction } from "@/app/actions/admin/referrals"
import { AdminHeader } from "@/components/admin/admin-header"
import { AdminReferralsPage } from "@/components/admin/AdminReferralsPage"

export const dynamic = "force-dynamic"

export default async function AdminIndicacoesPage() {
    await requireAdmin("moderator")
    const user = await getCurrentUser()
    const supabase = await createClient()
    const { data: profile } = await supabase
        .from("user_profiles")
        .select("full_name")
        .eq("user_id", user?.id)
        .maybeSingle()

    const userProfile = profile
        ? {
              fullName: profile.full_name || "Admin",
              email: user?.email || "",
              initials:
                  profile.full_name
                      ?.split(" ")
                      .map((n: string) => n[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2) || "A",
              avatarColor: "bg-brand-green",
          }
        : undefined

    const res = await adminGetReferralsOverviewAction()
    const initialData =
        res.success && res.data
            ? res.data
            : {
                  stats: {
                      totalReferrers: 0,
                      totalReferrals: 0,
                      totalPendingAmount: 0,
                      totalPaidAmount: 0,
                      pendingCommissionsCount: 0,
                  },
                  referrers: [],
              }

    return (
        <>
            <AdminHeader pageTitle="Indicações & Comissões" userProfile={userProfile} />
            <FadeIn className="flex-1">
                <AdminReferralsPage initialData={initialData} />
            </FadeIn>
        </>
    )
}
