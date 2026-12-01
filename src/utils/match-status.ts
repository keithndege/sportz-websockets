// Reuse the status values defined alongside request validation.
import { MATCH_STATUS } from "../validation/matches.js";

// Make the shared status values available from this utility module as well.
export { MATCH_STATUS };

// Derive the permitted status type directly from the canonical constant.
type MatchStatus = (typeof MATCH_STATUS)[keyof typeof MATCH_STATUS];
// Accept either database Date values or date strings from request data.
type MatchTime = Date | string;

// Describe the match fields needed when synchronizing its status.
type MatchToSync = {
    startTime: MatchTime;
    endTime: MatchTime;
    status: MatchStatus;
};

// Allow database update callbacks to be synchronous or asynchronous.
type StatusUpdater = (status: MatchStatus) => void | Promise<void>;

// Calculate the status implied by the match's start and end times.
export function getMatchStatus(
    startTime: MatchTime,
    endTime: MatchTime,
    now: Date = new Date(),
): MatchStatus | null {
    // Convert string timestamps to Date objects while keeping existing Date values.
    const start = startTime instanceof Date ? startTime : new Date(startTime);
    const end = endTime instanceof Date ? endTime : new Date(endTime);

    // Invalid timestamps cannot produce a reliable match status.
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return null;
    }

    // A match is scheduled until its start time.
    if (now < start) {
        return MATCH_STATUS.SCHEDULED;
    }
    // A match is finished after its end time.
    if (now > end) {
        return MATCH_STATUS.FINISHED;
    }
    // All times between the start and end indicate a live match.
    return MATCH_STATUS.LIVE;
}


// Persist a newly calculated status only when it differs from the current value.
export async function syncMatchStatus(
    match: MatchToSync,
    updateStatus: StatusUpdater,
): Promise<MatchStatus> {
    // Calculate the status using the current time.
    const nextStatus = getMatchStatus(match.startTime, match.endTime);
    // Keep the existing status if either timestamp was invalid.
    if (!nextStatus) {
        return match.status;
    }
    // Update storage and the in-memory match only when a transition is needed.
    if (match.status !== nextStatus) {
        await updateStatus(nextStatus);
        match.status = nextStatus;
    }
    return match.status;
}