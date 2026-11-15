export type ApiEnvelope<T> = {
  data: T;
  message: string;
  success?: boolean;
};

export type ApiErrorPayload = {
  code?: string;
  details?: Record<string, unknown>;
  message: string;
};
