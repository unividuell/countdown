package org.unividuell.countdown.core.community

import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.justRun
import io.mockk.verify
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.put
import org.unividuell.auth.test.withCsrfToken
import org.unividuell.countdown.core.TEST_USER_ID
import org.unividuell.countdown.core.TestcontainersConfiguration
import org.unividuell.countdown.core.community.internal.CommunityAccess
import org.unividuell.countdown.core.community.internal.CommunityAccessDeniedException
import org.unividuell.countdown.core.community.internal.TagDrawing
import org.unividuell.countdown.core.community.internal.TrophyTagService
import org.unividuell.countdown.core.principalFor
import java.util.UUID

@Import(TestcontainersConfiguration::class)
@SpringBootTest
@AutoConfigureMockMvc
class TrophyTagControllerTest(@Autowired val mockMvc: MockMvc) {
    @MockkBean lateinit var access: CommunityAccess
    @MockkBean lateinit var tags: TrophyTagService

    private val uid = TEST_USER_ID
    private val drawing = TagDrawing(version = 1, strokes = listOf(listOf(0, 0, 100, 50)), webs = listOf(listOf(0, 0, 0, 90)))
    private val json = """{"version":1,"strokes":[[0,0,100,50]],"webs":[[0,0,0,90]]}"""

    private fun admitted(slug: String): UUID {
        val id = UUID.randomUUID()
        every { access.requireActiveMember(userId = uid, isSuperAdmin = false, slug = slug) } returns
            Community(id = id, name = "Team", slug = slug, createdBy = uid)
        return id
    }

    private fun path(slug: String) = "/api/communities/$slug/me/trophy-tag"

    private fun put(slug: String, body: String) = mockMvc.put(path(slug)) {
        with(principalFor()); with(withCsrfToken())
        contentType = MediaType.APPLICATION_JSON
        content = body
    }

    @Test
    fun `GET answers the own tag`() {
        val id = admitted("huettehuette")
        every { tags.get(communityId = id, userId = uid) } returns drawing

        mockMvc.get(path("huettehuette")) { with(principalFor()) }
            .andExpect { status { isOk() }; content { json(json) } }
    }

    @Test
    fun `GET without a tag is 204`() {
        val id = admitted("huettehuette")
        every { tags.get(communityId = id, userId = uid) } returns null

        mockMvc.get(path("huettehuette")) { with(principalFor()) }.andExpect { status { isNoContent() } }
    }

    @Test
    fun `PUT stores the drawing`() {
        val id = admitted("huettehuette")
        justRun { tags.put(communityId = id, userId = uid, drawing = drawing) }

        put(slug = "huettehuette", body = json).andExpect { status { isNoContent() } }

        verify { tags.put(communityId = id, userId = uid, drawing = drawing) }
    }

    @Test
    fun `PUT outside the field is a 400 and stores nothing`() {
        admitted("huettehuette")

        put(slug = "huettehuette", body = """{"version":1,"strokes":[[0,836]],"webs":[]}""")
            .andExpect { status { isBadRequest() } }

        verify(exactly = 0) { tags.put(communityId = any(), userId = any(), drawing = any()) }
    }

    @Test
    fun `DELETE removes the tag`() {
        val id = admitted("huettehuette")
        justRun { tags.delete(communityId = id, userId = uid) }

        mockMvc.delete(path("huettehuette")) { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNoContent() } }

        verify { tags.delete(communityId = id, userId = uid) }
    }

    @Test
    fun `a community without the trophy answers 404 on every call`() {
        admitted("team")

        mockMvc.get(path("team")) { with(principalFor()) }.andExpect { status { isNotFound() } }
        put(slug = "team", body = json).andExpect { status { isNotFound() } }
        mockMvc.delete(path("team")) { with(principalFor()); with(withCsrfToken()) }
            .andExpect { status { isNotFound() } }

        verify(exactly = 0) { tags.get(communityId = any(), userId = any()) }
        verify(exactly = 0) { tags.put(communityId = any(), userId = any(), drawing = any()) }
        verify(exactly = 0) { tags.delete(communityId = any(), userId = any()) }
    }

    @Test
    fun `a stranger gets 404`() {
        every { access.requireActiveMember(userId = uid, isSuperAdmin = false, slug = "huettehuette") } throws
            CommunityAccessDeniedException()

        mockMvc.get(path("huettehuette")) { with(principalFor()) }.andExpect { status { isNotFound() } }
    }
}
