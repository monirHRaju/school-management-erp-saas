const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export interface SchoolChoice {
  schoolId: string;
  name: string;
  slug: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  feature?: string;
  metric?: string;
  schools?: SchoolChoice[];

  constructor(
    message: string,
    opts: { status: number; code?: string; feature?: string; metric?: string; schools?: SchoolChoice[] }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.code = opts.code;
    this.feature = opts.feature;
    this.metric = opts.metric;
    this.schools = opts.schools;
  }
}

const SUBSCRIPTION_GATE_CODES = new Set([
  'PLAN_FEATURE_REQUIRED',
  'QUOTA_EXCEEDED',
  'SUBSCRIPTION_EXPIRED',
  'TENANT_SUSPENDED',
  'SETTING_CAP_EXCEEDED',
  'ATTENDANCE_WINDOW_EXCEEDED',
]);

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const { token, ...fetchOptions } = options;
  const baseUrl = getApiUrl().replace(/\/$/, '');
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers as Record<string, string>),
  };
  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(url, { ...fetchOptions, headers });
  } catch (err) {
    const message =
      err instanceof TypeError && err.message === 'Failed to fetch'
        ? `Cannot reach the API at ${baseUrl}. Is the backend server running?`
        : err instanceof Error
          ? err.message
          : 'Network error';
    throw new Error(message);
  }
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    code?: string;
    feature?: string;
    metric?: string;
    schools?: SchoolChoice[];
  };
  if (!res.ok) {
    const msg = data?.error || data?.message || res.statusText || 'Request failed';
    if (typeof window !== 'undefined' && data?.code && SUBSCRIPTION_GATE_CODES.has(data.code)) {
      window.dispatchEvent(
        new CustomEvent('subscription:gate', {
          detail: {
            code: data.code,
            feature: data.feature,
            metric: data.metric,
            message: msg,
          },
        })
      );
    }
    throw new ApiError(msg, {
      status: res.status,
      code: data?.code,
      feature: data?.feature,
      metric: data?.metric,
      schools: data?.schools,
    });
  }
  return data as T;
}

export { getApiUrl };
