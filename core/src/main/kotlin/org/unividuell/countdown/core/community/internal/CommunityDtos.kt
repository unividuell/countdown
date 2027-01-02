package org.unividuell.countdown.core.community.internal

import org.unividuell.countdown.core.community.Community
import org.unividuell.countdown.core.community.CommunityEdition
import org.unividuell.countdown.core.community.MemberIdentity
import java.time.Instant
import java.util.UUID

data class EditionResponse(
    /** Stable across edits — the seed for presentational picks such as the closing poster. */
    val id: UUID,
    val label: String?,
    val targetAt: Instant,
    val targetTimezone: String,
    /** Admins only, so phase two is no spoiler. `null` = no phase two, or the viewer is no admin. */
    val phaseTwoStartRound: Int?,
    val gamesFromRound: Int,
    val gamesUntilRound: Int,
    val frozen: Boolean,
)
data class CommunityResponse(
    val id: UUID, val name: String, val slug: String,
    /** `null` until an admin has set the run up. */
    val edition: EditionResponse?,
    val viewerIsAdmin: Boolean,
    /** How the viewer appears here; null when they have no membership row in this community. */
    val viewerIdentity: MemberIdentity?,
    /** This community owns the engraved trophy, see [TrophyProperties]. */
    val hasTrophy: Boolean,
)
data class CommunitySummary(val id: UUID, val name: String, val slug: String)
data class CreateCommunityRequest(val name: String)
data class UpdateCommunityRequest(val name: String)
data class EditionRequest(
    val label: String?,
    val targetAt: Instant,
    val targetTimezone: String,
    val phaseTwoStartRound: Int?,
    val gamesFromRound: Int,
) {
    fun toDraft() = EditionDraft(
        label = label,
        targetAt = targetAt,
        targetTimezone = targetTimezone,
        phaseTwoStartRound = phaseTwoStartRound,
        gamesFromRound = gamesFromRound,
    )
}
data class InviteResponse(val url: String, val expiresAt: Instant)
/** What an anonymous visitor may learn from an invite link: who is inviting. Nothing else. */
data class InvitePeekResponse(val name: String)
data class SelectionRequest(val communityId: UUID)
/** What an admin sees of a member: enough to tell a stranger, and deliberately not the e-mail. */
data class MemberResponse(
    val userId: UUID, val identity: MemberIdentity,
    val githubLogin: String, val githubName: String?, val provider: String,
    val status: String, val isAdmin: Boolean, val joinedAt: Instant?,
)
data class AcceptResponse(val name: String, val slug: String)

data class LivePointsResponse(val points: Int, val provisional: Boolean)

@com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
data class RosterPointsResponse(val stable: Int, val live: LivePointsResponse?)

data class RosterMemberResponse(
    val userId: UUID,
    val shortName: String,
    val fullName: String,
    val bgColorHex: String,
    val points: RosterPointsResponse,
    val streak: Int,
)

fun CommunityEdition.toResponse(frozen: Boolean, viewerIsAdmin: Boolean) = EditionResponse(
    id = requireNotNull(id),
    label = label,
    targetAt = targetAt,
    targetTimezone = targetTimezone,
    phaseTwoStartRound = phaseTwoStartRound.takeIf { viewerIsAdmin },
    gamesFromRound = gamesFromRound,
    gamesUntilRound = gamesUntilRound,
    frozen = frozen,
)
fun Community.toResponse(
    edition: EditionResponse?,
    viewerIsAdmin: Boolean,
    viewerIdentity: MemberIdentity?,
    hasTrophy: Boolean,
) = CommunityResponse(
    id = requireNotNull(id), name = name, slug = slug,
    edition = edition,
    viewerIsAdmin = viewerIsAdmin, viewerIdentity = viewerIdentity,
    hasTrophy = hasTrophy,
)
fun Community.toSummary() = CommunitySummary(id = requireNotNull(id), name = name, slug = slug)

data class MemberProfileResponse(
    /** The raw override; null on either field means the global profile applies to it. */
    val displayName: String?,
    val bgColorHex: String?,
    /** What that resolves to — what the roster draws for this member today. */
    val identity: MemberIdentity,
)
data class UpdateMemberProfileRequest(val displayName: String?, val bgColorHex: String?)

data class SuperAdminMemberResponse(
    val userId: UUID, val username: String, val githubLogin: String,
    val status: String, val isAdmin: Boolean, val joinedAt: Instant?,
)
data class SuperAdminCommunityResponse(
    val id: UUID, val name: String, val slug: String,
    val targetAt: Instant?, val targetTimezone: String, val createdAt: Instant?,
    val members: List<SuperAdminMemberResponse>,
)
