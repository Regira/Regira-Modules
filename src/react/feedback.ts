import { useMemo } from "react"
import { createFeedback, FeedbackStatus, type FeedbackIn, type FeedbackSink, type FeedbackState } from "../core/feedback/feedback"
import type { FeedbackError } from "../core/feedback/errors"
import { useController } from "./box"

/** what a feedback shows on this render, and the four methods a controller reports through */
export interface FeedbackView extends FeedbackSink {
    /** FeedbackStatus.none (""), pending ("Pending"), success ("Success") or failed ("Failed") */
    status: FeedbackStatus
    message: string
    /**
     * the server's field map (toFeedbackError) of a refused save or remove, with entity-level messages under "" — render
     * it beside message. Undefined for a refusal without one (a 403, 404 or 409, no answer): its text is in `message`, so
     * show `message` whenever `status` is FeedbackStatus.failed. FeedbackError = string | Record<string, string | Array<string>>
     */
    error: FeedbackError | undefined
    /** busy flag — `status === FeedbackStatus.pending`, so a view can disable its buttons without re-deriving it */
    isPending: boolean
}

/** the state's values as they are now, with its methods */
export function feedbackView(state: FeedbackState): FeedbackView {
    return {
        status: state.status.value,
        message: state.message.value,
        error: state.error.value,
        isPending: state.isPending(),
        pending: state.pending,
        success: state.success,
        fail: state.fail,
        reset: state.reset,
    }
}

/**
 * A feedback of the component's own. Pass it to another hook (`useSearchView({ …, feedback })`) and both report to
 * it; the methods keep one identity across renders.
 */
export function useFeedback(input: FeedbackIn = {}): FeedbackView {
    const [state, version] = useController((box) => createFeedback({ ...input, box }))
    return useMemo(() => feedbackView(state), [state, version])
}
