export const DEVICE_CATEGORIES = [
  'Smartphone',
  'Tablet',
  'Laptop',
  'Desktop Computer',
  'Electronics',
  'Custom Hardware',
  'Other',
];

export const DEVICE_CONDITIONS = [
  'Working',
  'Partially Functional',
  'Not Powering On',
  'Physically Damaged',
  'Liquid Damaged',
  'Other',
];

export const SERVICE_OPTIONS = [
  'Phone Repair',
  'Screen Replacement',
  'Battery Replacement',
  'Charging Port Repair',
  'Software Troubleshooting',
  'Computer Repair',
  'Hardware Upgrades',
  'Custom Hardware Modification',
  'Soldering and Electronics Repair',
  'Microcontroller Modification',
  'Other',
];

export const CONTACT_METHODS = ['Email', 'Phone', 'Text'];

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB
export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return EMAIL_REGEX.test(trimmed);
}

export function validateRepairPayload(payload) {
  const errors = {};

  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = 'Full name is required (2–120 characters).';
  }

  const email = typeof payload.email === 'string' ? payload.email.trim() : '';
  if (!validateEmail(email)) {
    errors.email = 'A valid email address is required.';
  }

  const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
  if (phone && (phone.length < 7 || phone.length > 30 || !/^[+\d\s().-]+$/.test(phone))) {
    errors.phone = 'Please enter a valid phone number or leave blank.';
  }

  if (!CONTACT_METHODS.includes(payload.preferredContact)) {
    errors.preferredContact = 'Select a preferred contact method.';
  }

  if (!DEVICE_CATEGORIES.includes(payload.deviceCategory)) {
    errors.deviceCategory = 'Select a valid device category.';
  }

  const manufacturer =
    typeof payload.manufacturer === 'string' ? payload.manufacturer.trim() : '';
  if (manufacturer.length < 1 || manufacturer.length > 80) {
    errors.manufacturer = 'Manufacturer is required.';
  }

  const model = typeof payload.model === 'string' ? payload.model.trim() : '';
  if (model.length < 1 || model.length > 100) {
    errors.model = 'Model is required.';
  }

  if (!DEVICE_CONDITIONS.includes(payload.deviceCondition)) {
    errors.deviceCondition = 'Select the current device condition.';
  }

  const services = Array.isArray(payload.services) ? payload.services : [];
  const validServices = services.filter((s) => SERVICE_OPTIONS.includes(s));
  if (validServices.length === 0) {
    errors.services = 'Select at least one requested service.';
  }

  const description =
    typeof payload.description === 'string' ? payload.description.trim() : '';
  if (description.length < 15 || description.length > 4000) {
    errors.description = 'Please describe the issue or modification (15–4000 characters).';
  }

  if (payload.additionalInfo && String(payload.additionalInfo).length > 1500) {
    errors.additionalInfo = 'Additional information must be under 1500 characters.';
  }

  if (payload.consent !== true) {
    errors.consent = 'You must acknowledge voluntary submission and the Privacy Policy.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
