export const DEVICE_CATEGORIES: string[];
export const DEVICE_CONDITIONS: string[];
export const SERVICE_OPTIONS: string[];
export const CONTACT_METHODS: string[];
export const MAX_ATTACHMENT_BYTES: number;
export const ALLOWED_IMAGE_MIMES: Set<string>;

export function validateEmail(email: string): boolean;
export function validateRepairPayload(payload: Record<string, unknown>): {
  valid: boolean;
  errors: Record<string, string>;
};
