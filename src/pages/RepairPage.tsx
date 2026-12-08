import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Mail,
  Send,
  Upload,
  Wrench,
} from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useRouter } from '../router/Router';
import {
  ALLOWED_IMAGE_MIMES,
  CONTACT_METHODS,
  DEVICE_CATEGORIES,
  DEVICE_CONDITIONS,
  MAX_ATTACHMENT_BYTES,
  SERVICE_OPTIONS,
  validateRepairPayload,
} from '../repair/repairValidator.mjs';

export const RepairPage: React.FC = () => {
  const { navigate } = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredContact, setPreferredContact] = useState('Email');

  const [deviceCategory, setDeviceCategory] = useState('Smartphone');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [deviceCondition, setDeviceCondition] = useState('Partially Functional');

  const [services, setServices] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState('');
  const [consent, setConsent] = useState(false);

  // Honeypot field for automated bot filtering
  const [botTrap, setBotTrap] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [formattedSummary, setFormattedSummary] = useState('');
  const [copied, setCopied] = useState(false);

  const toggleService = (service: string) => {
    setServices((prev) =>
      prev.includes(service) ? prev.filter((s) => s !== service) : [...prev, service]
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAttachmentError('');
    const file = e.target.files?.[0] || null;
    if (!file) {
      setAttachment(null);
      return;
    }
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      setAttachmentError('Only JPEG, PNG, or WebP images are permitted.');
      e.target.value = '';
      setAttachment(null);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentError('Attachment exceeds the 4 MB maximum size.');
      e.target.value = '';
      setAttachment(null);
      return;
    }
    setAttachment(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (botTrap.trim() !== '') {
      setSubmitStatus('success');
      return;
    }

    setSubmitStatus('idle');
    setCopied(false);

    const payload = {
      fullName,
      email,
      phone,
      preferredContact,
      deviceCategory,
      manufacturer,
      model,
      deviceCondition,
      services,
      description,
      additionalInfo,
      consent,
    };

    const validation = validateRepairPayload(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    if (attachmentError) {
      return;
    }

    setErrors({});

    const subject = `[GTR Repair] ${deviceCategory} — ${manufacturer.trim()} ${model.trim()}`;
    const bodyLines = [
      'GhosTechRepair — Repair & Modification Request',
      '==============================================',
      `Submitted (UTC): ${new Date().toISOString()}`,
      '',
      'Customer Information:',
      `- Full Name: ${fullName.trim()}`,
      `- Email: ${email.trim()}`,
      `- Phone: ${phone.trim() || 'Not provided'}`,
      `- Preferred Contact: ${preferredContact}`,
      '',
      'Device Information:',
      `- Category: ${deviceCategory}`,
      `- Manufacturer: ${manufacturer.trim()}`,
      `- Model: ${model.trim()}`,
      `- Condition: ${deviceCondition}`,
      `- Requested Services: ${services.join(', ')}`,
      '',
      'Problem / Modification Description:',
      description.trim(),
      '',
      additionalInfo.trim() ? `Additional Information:\n${additionalInfo.trim()}\n` : '',
      attachment
        ? `Note: Please attach your image ("${attachment.name}") directly to this email before sending.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    setFormattedSummary(bodyLines);
    setSubmitStatus('success');

    const mailtoUri = `mailto:${siteConfig.repairEmail}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyLines)}`;
    window.location.href = mailtoUri;
  };

  const copySummary = async () => {
    if (!formattedSummary) return;
    try {
      await navigator.clipboard.writeText(formattedSummary);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="section" style={{ borderBottom: 'none' }}>
      <div className="container" style={{ maxWidth: '880px' }}>
        <div className="section-header">
          <div className="section-kicker">GTR // SERVICE INTAKE</div>
          <h1 className="section-title">Repair &amp; Hardware Modifications</h1>
          <p className="section-subtitle">
            Complete the form below to generate a structured repair or hardware modification
            request and open it directly in your email client.
          </p>
        </div>

        {submitStatus === 'success' && (
          <div className="alert alert-success" style={{ marginBottom: '1.5rem', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
              <strong>
                Your email app should now open with your pre-filled request. Send the email to
                complete your submission.
              </strong>
            </div>
            {attachment && (
              <div style={{ fontSize: '0.88rem' }}>
                Reminder: Attach <strong>{attachment.name}</strong> directly in your email client
                before hitting send.
              </div>
            )}
            <div className="cta-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={copySummary}
              >
                <ClipboardCopy size={14} />
                {copied ? 'Copied to Clipboard' : 'Copy Request Text'}
              </button>
              <a
                href={`mailto:${siteConfig.repairEmail}`}
                className="btn btn-secondary btn-sm"
              >
                <Mail size={14} />
                Open Email Client Again
              </a>
            </div>
          </div>
        )}

        {submitStatus === 'error' && (
          <div className="alert alert-danger" style={{ marginBottom: '1.5rem' }}>
            <AlertTriangle size={20} style={{ flexShrink: 0 }} />
            <div>Please fix the highlighted fields before submitting.</div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="card">
          {/* Hidden Honeypot Field */}
          <div style={{ display: 'none' }} aria-hidden="true">
            <label htmlFor="website_url">Leave blank</label>
            <input
              id="website_url"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={botTrap}
              onChange={(e) => setBotTrap(e.target.value)}
            />
          </div>

          {/* Customer Information */}
          <h2 style={{ marginTop: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Wrench size={18} color="#00d4ff" />
            1. Customer Information
          </h2>
          <div className="form-grid" style={{ marginBottom: '1.75rem' }}>
            <div className="field">
              <label htmlFor="fullName">
                Full Name<span className="required-star">*</span>
              </label>
              <input
                id="fullName"
                type="text"
                className="input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                maxLength={120}
                placeholder="Alex Rivera"
              />
              {errors.fullName && <span className="field-error">{errors.fullName}</span>}
            </div>

            <div className="field">
              <label htmlFor="email">
                Email Address<span className="required-star">*</span>
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
                placeholder="you@example.com"
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>

            <div className="field">
              <label htmlFor="phone">Phone Number (Optional)</label>
              <input
                id="phone"
                type="tel"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                placeholder="+1 (555) 010-9988"
              />
              {errors.phone && <span className="field-error">{errors.phone}</span>}
            </div>

            <div className="field">
              <label htmlFor="preferredContact">
                Preferred Contact Method<span className="required-star">*</span>
              </label>
              <select
                id="preferredContact"
                className="select"
                value={preferredContact}
                onChange={(e) => setPreferredContact(e.target.value)}
              >
                {CONTACT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              {errors.preferredContact && (
                <span className="field-error">{errors.preferredContact}</span>
              )}
            </div>
          </div>

          {/* Device Information */}
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>2. Device Information</h2>
          <div className="form-grid" style={{ marginBottom: '1.75rem' }}>
            <div className="field">
              <label htmlFor="deviceCategory">
                Device Category<span className="required-star">*</span>
              </label>
              <select
                id="deviceCategory"
                className="select"
                value={deviceCategory}
                onChange={(e) => setDeviceCategory(e.target.value)}
              >
                {DEVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {errors.deviceCategory && (
                <span className="field-error">{errors.deviceCategory}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="deviceCondition">
                Device Condition<span className="required-star">*</span>
              </label>
              <select
                id="deviceCondition"
                className="select"
                value={deviceCondition}
                onChange={(e) => setDeviceCondition(e.target.value)}
              >
                {DEVICE_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
              {errors.deviceCondition && (
                <span className="field-error">{errors.deviceCondition}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="manufacturer">
                Manufacturer<span className="required-star">*</span>
              </label>
              <input
                id="manufacturer"
                type="text"
                className="input"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                required
                maxLength={80}
                placeholder="Apple, Samsung, Lenovo, Espressif, Custom..."
              />
              {errors.manufacturer && (
                <span className="field-error">{errors.manufacturer}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="model">
                Model<span className="required-star">*</span>
              </label>
              <input
                id="model"
                type="text"
                className="input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                maxLength={100}
                placeholder="iPhone 14 Pro, ThinkPad X1, ESP32-S3 DevKit..."
              />
              {errors.model && <span className="field-error">{errors.model}</span>}
            </div>
          </div>

          {/* Services Requested */}
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>
            3. Service Requested<span className="required-star">*</span>
          </h2>
          <div className="checkbox-grid" style={{ marginBottom: '0.5rem' }}>
            {SERVICE_OPTIONS.map((service) => (
              <label key={service} className="checkbox-item">
                <input
                  type="checkbox"
                  checked={services.includes(service)}
                  onChange={() => toggleService(service)}
                />
                <span>{service}</span>
              </label>
            ))}
          </div>
          {errors.services && (
            <div className="field-error" style={{ marginBottom: '1rem' }}>
              {errors.services}
            </div>
          )}

          {/* Description & Attachment */}
          <h2 style={{ fontSize: '1.15rem', marginTop: '1.5rem', marginBottom: '0.85rem' }}>
            4. Request Description
          </h2>
          <div className="form-grid" style={{ marginBottom: '1.5rem' }}>
            <div className="field field-full">
              <label htmlFor="description">
                Problem or Modification Details<span className="required-star">*</span>
              </label>
              <textarea
                id="description"
                className="textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                maxLength={4000}
                placeholder="Describe symptoms, prior repair attempts, liquid exposure, or the exact hardware modification you want built..."
              />
              {errors.description && (
                <span className="field-error">{errors.description}</span>
              )}
            </div>

            <div className="field field-full">
              <label htmlFor="attachment">
                Optional Image Reference (JPEG, PNG, or WebP — max 4 MB; attach in email client)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={15} />
                  <span>{attachment ? attachment.name : 'Choose Image'}</span>
                  <input
                    id="attachment"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={handleFileChange}
                  />
                </label>
                {attachment && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setAttachment(null)}
                  >
                    Remove
                  </button>
                )}
              </div>
              {attachmentError && <span className="field-error">{attachmentError}</span>}
            </div>

            <div className="field field-full">
              <label htmlFor="additionalInfo">Optional Additional Information</label>
              <input
                id="additionalInfo"
                type="text"
                className="input"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                maxLength={1500}
                placeholder="Timeline constraints, shipping vs. local drop-off preference, etc."
              />
              {errors.additionalInfo && (
                <span className="field-error">{errors.additionalInfo}</span>
              )}
            </div>
          </div>

          {/* Consent */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
                cursor: 'pointer',
                fontSize: '0.9rem',
              }}
            >
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                style={{ marginTop: '0.25rem', accentColor: '#00d4ff' }}
              />
              <span>
                I acknowledge that I am submitting this repair or modification request voluntarily
                and agree to the{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/privacy');
                  }}
                >
                  Privacy Policy
                </a>{' '}
                and{' '}
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/terms');
                  }}
                >
                  Terms of Use
                </a>
                .<span className="required-star">*</span>
              </span>
            </label>
            {errors.consent && <div className="field-error">{errors.consent}</div>}
          </div>

          <button type="submit" className="btn btn-primary">
            <Send size={16} />
            Submit Request
          </button>
        </form>
      </div>
    </section>
  );
};
