package org.unividuell.countdown.core.community.internal

import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.unividuell.countdown.core.iam.AuthenticatedUser
import org.unividuell.countdown.core.iam.isSuperAdmin
import java.util.UUID

/** The caller's own tag for the trophy. 404 in every community that has none. */
@RestController
@RequestMapping("/api/communities/{slug}/me/trophy-tag")
class TrophyTagController(
    private val access: CommunityAccess,
    private val trophy: TrophyProperties,
    private val tags: TrophyTagService,
) {

    @GetMapping
    fun get(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): ResponseEntity<TagDrawing> {
        val drawing = tags.get(communityId = admit(me = me, slug = slug), userId = me.id)
        return if (drawing == null) ResponseEntity.noContent().build() else ResponseEntity.ok(drawing)
    }

    @PutMapping
    fun put(
        @AuthenticationPrincipal me: AuthenticatedUser,
        @PathVariable slug: String,
        @RequestBody body: TagDrawing,
    ): ResponseEntity<Void> {
        val communityId = admit(me = me, slug = slug)
        body.validate()

        tags.put(communityId = communityId, userId = me.id, drawing = body)
        return ResponseEntity.noContent().build()
    }

    @DeleteMapping
    fun delete(@AuthenticationPrincipal me: AuthenticatedUser, @PathVariable slug: String): ResponseEntity<Void> {
        tags.delete(communityId = admit(me = me, slug = slug), userId = me.id)
        return ResponseEntity.noContent().build()
    }

    private fun admit(me: AuthenticatedUser, slug: String): UUID {
        val c = access.requireActiveMember(userId = me.id, isSuperAdmin = me.isSuperAdmin, slug = slug)
        if (!trophy.isFor(c.slug)) throw CommunityAccessDeniedException()

        return requireNotNull(c.id)
    }
}
