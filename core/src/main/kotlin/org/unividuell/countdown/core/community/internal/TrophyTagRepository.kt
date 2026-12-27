package org.unividuell.countdown.core.community.internal

import org.springframework.data.jdbc.repository.query.Modifying
import org.springframework.data.jdbc.repository.query.Query
import org.springframework.data.repository.CrudRepository
import java.util.UUID

interface TrophyTagRepository : CrudRepository<TrophyTag, UUID> {
    fun findByMemberId(memberId: UUID): TrophyTag?

    /** Creates or replaces; one statement, so two tabs saving at once cannot collide. */
    @Modifying
    @Query(
        """
        INSERT INTO community.trophy_tags (member_id, drawing)
        VALUES (:memberId, CAST(:drawing AS jsonb))
        ON CONFLICT (member_id)
            DO UPDATE SET drawing = EXCLUDED.drawing, updated_at = now()
        """,
    )
    fun store(memberId: UUID, drawing: String): Int

    @Modifying
    @Query("DELETE FROM community.trophy_tags WHERE member_id = :memberId")
    fun deleteByMemberId(memberId: UUID): Int
}
