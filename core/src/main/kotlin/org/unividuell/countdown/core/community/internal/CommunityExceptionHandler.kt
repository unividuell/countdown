package org.unividuell.countdown.core.community.internal

import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice

@RestControllerAdvice(basePackages = ["org.unividuell.countdown.core.community.internal"])
class CommunityExceptionHandler {
    @ExceptionHandler(
        SlugUnavailableException::class,
        LastAdminException::class,
        EditionConflictException::class,
        EditionFrozenException::class,
    )
    fun conflict(e: RuntimeException) = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.message ?: "conflict")

    @ExceptionHandler(
        CommunityAccessDeniedException::class,
        InviteNotFoundException::class,
        EditionNotFoundException::class,
    )
    fun notFound(e: RuntimeException) = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.message ?: "not found")

    @ExceptionHandler(NotAdminException::class, CommunityCreationNotAllowedException::class)
    fun forbidden(e: RuntimeException) = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.message ?: "forbidden")

    /** Names the community: that is how the join page tells this 403 from any other. */
    @ExceptionHandler(RemovedFromCommunityException::class)
    fun removed(e: RemovedFromCommunityException) =
        ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.message ?: "removed")
            .apply { setProperty("communityName", e.communityName) }

    @ExceptionHandler(InviteExpiredException::class)
    fun gone(e: RuntimeException) = ProblemDetail.forStatusAndDetail(HttpStatus.GONE, e.message ?: "gone")

    @ExceptionHandler(IllegalArgumentException::class)
    fun badRequest(e: IllegalArgumentException) = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.message ?: "bad request")
}
