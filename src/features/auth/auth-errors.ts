/**
 * Extracts a human-readable error message from `ApiError`, NestJS
 * `{ success: false, error: { message } }` envelopes, or NextAuth errors.
 */
export function getAuthErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  if (err && typeof err === "object") {
    const responseData = (
      err as { response?: { data?: Record<string, unknown> | null } }
    ).response?.data;
    if (responseData && typeof responseData === "object") {
      const nestedError = responseData.error;
      if (
        nestedError &&
        typeof nestedError === "object" &&
        typeof (nestedError as { message?: unknown }).message === "string" &&
        ((nestedError as { message: string }).message || "").trim().length > 0
      ) {
        return (nestedError as { message: string }).message;
      }
      if (
        typeof responseData.message === "string" &&
        responseData.message.trim().length > 0
      ) {
        return responseData.message;
      }
    }
  }
  return fallback;
}

export function getWelcomeBonusDeniedMessage(
  deniedReason?: string | null,
): string | null {
  if (!deniedReason) return null;
  return deniedReason === "USER_ALREADY_CLAIMED"
    ? "Welcome bonus was already claimed on this phone number."
    : "Welcome bonus was already claimed on this device.";
}
