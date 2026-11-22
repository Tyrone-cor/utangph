export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
  [extension: string]: unknown;
}

export interface User {
  id: string;
  name: string;
  username?: string;
  public_display_name?: string;
  public_avatar?: string | null;
  email: string;
  has_pin: boolean;
  email_verified_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Resource<T> {
  data: T;
}

export interface AuthSession extends Resource<User> {
  meta: {
    token: string;
    token_type: 'Bearer';
    expires_at: string | null;
  };
}

export interface LoginInput {
  email: string;
  password: string;
  device_name: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  pin: string;
  pin_confirmation: string;
  device_name?: string | null;
}

export interface PinInput {
  pin: string;
  pin_confirmation: string;
}

export interface ChangePinInput extends PinInput {
  current_pin: string;
}

export interface PinUnlock {
  data: { has_pin: true };
  meta: { unlock_token: string; expires_at: string };
}

export interface ResetPasswordInput {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  idempotencyKey?: string;
  authenticated?: boolean;
}

export type AuthOptions = Pick<RequestOptions, 'signal' | 'idempotencyKey'>;

export interface ApiResponse<T> {
  body: T | null;
  response: Response;
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  getPinToken?: () => string | null;
  onPinRequired?: (type: string) => void;
  getLocale?: () => string | undefined | Promise<string | undefined>;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

export interface ApiClient {
  request<T = unknown>(path: string, options?: RequestOptions): Promise<ApiResponse<T>>;
  auth: {
    register(input: RegisterInput, options?: AuthOptions): Promise<AuthSession>;
    login(input: LoginInput, options?: AuthOptions): Promise<AuthSession>;
    me(options?: Pick<AuthOptions, 'signal'>): Promise<Resource<User>>;
    setupPin(input: PinInput): Promise<PinUnlock>;
    verifyPin(pin: string): Promise<PinUnlock>;
    changePin(input: ChangePinInput): Promise<PinUnlock>;
    lockPin(unlockToken: string): Promise<void>;
    logout(options?: Pick<AuthOptions, 'signal'>): Promise<void>;
    forgotPassword(email: string, options?: AuthOptions): Promise<{ message: string }>;
    resetPassword(input: ResetPasswordInput, options?: Pick<AuthOptions, 'signal'>): Promise<{ message: string }>;
  };
}

export class ApiError extends Error {
  constructor(response: Response, problem?: ProblemDetails | null);
  readonly status: number;
  readonly problem: ProblemDetails | null;
  readonly response: Response;
  readonly requestId: string | null;
}

export class ApiProtocolError extends Error {
  constructor(response: Response);
  readonly response: Response;
}

export class ApiTimeoutError extends Error {
  constructor(timeoutMs: number);
  readonly timeoutMs: number;
}

export function createApiClient(options: ApiClientOptions): ApiClient;
