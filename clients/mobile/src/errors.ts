import { ApiError } from "@untangph/api-client";
import { describeError } from "@untangph/auth";

export function errorMessage(failure: unknown): string {
    if (failure instanceof ApiError || failure instanceof TypeError)
        return describeError(failure);
    return failure instanceof Error ? failure.message : describeError(failure);
}
