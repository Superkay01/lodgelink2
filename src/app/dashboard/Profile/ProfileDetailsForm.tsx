
'use client';
import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';

export type ProfileDetails = {
  fullName: string;
  email: string;
  phone: string;
  school: string;
  department: string;
  avatarUrl?: string;
};

export default function ProfileDetailsForm({
  id,
  initialValues,
  isGoogleAccount,
  onSave,
  onCancel,
  onAvatarChange,
}: {
  id?: string;
  initialValues: ProfileDetails;
  isGoogleAccount: boolean;
  onSave: (values: ProfileDetails) => Promise<void>;
  onCancel: () => void;
  onAvatarChange?: (file: File | null, previewUrl?: string) => void;
}) {
  const [values, setValues] = useState<ProfileDetails>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setValues(initialValues), [initialValues]);

  const isValid = useMemo(() => {
    const e: Record<string, string> = {};
    if (!values.fullName.trim()) e.fullName = 'Full name is required';
    if (!/^\S+@\S+\.\S+$/.test(values.email)) e.email = 'Enter a valid email address';
    if (!values.phone.trim()) e.phone = 'Phone is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  }, [values]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    setSaving(true);
    try {
      await onSave(values);
    } finally {
      setSaving(false);
    }
  };

  const handleFile = (f: File | null) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      alert('Please upload an image ≤ 2MB');
      return;
    }
    const url = URL.createObjectURL(f);
    setValues((v) => ({ ...v, avatarUrl: url }));
    onAvatarChange?.(f, url);
  };

  return (
    <section id={id} className="bg-[color:var(--color-white)] rounded-2xl shadow-lg p-4 sm:p-6 ring-1 ring-black/5">
      <header className="mb-4">
        <h2 className="text-lg font-semibold text-[color:var(--color-dark-gray)]">Profile Details</h2>
        <p className="text-sm text-[color:var(--color-medium-gray)]">Update your personal information</p>
      </header>

      <form onSubmit={handleSubmit} noValidate>
        {/* Avatar upload */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
            Profile picture
          </label>
          <div className="flex items-center gap-3">
            <Image
              src={values.avatarUrl || '/avatar-placeholder.png'}
              alt="Avatar preview"
              width={20}
              height={20}
              className="w-20 h-20 rounded-full object-cover bg-[color:var(--color-light-blue)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-2 rounded-lg text-sm font-medium
                           bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                           hover:bg-[color:var(--color-medium-blue)]
                           focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
              >
                Upload new
              </button>
              <button
                type="button"
                onClick={() => {
                  setValues((v) => ({ ...v, avatarUrl: '' }));
                  onAvatarChange?.(null, undefined);
                }}
                className="px-3 py-2 rounded-lg text-sm font-medium border
                           border-[color:var(--color-steel-blue)]
                           text-[color:var(--color-royal-blue)]
                           hover:bg-[color:var(--color-light-blue)]
                           focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
              >
                Remove
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Full name */}
          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Full name
            </label>
            <input
              name="fullName"
              value={values.fullName}
              onChange={(e) => setValues({ ...values, fullName: e.target.value })}
              className={`w-full rounded-lg border p-2.5 min-h-[44px]
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]`}
              aria-invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? 'err-fullName' : undefined}
            />
            {errors.fullName && (
              <p id="err-fullName" className="mt-1 text-xs text-red-600">{errors.fullName}</p>
            )}
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Email {isGoogleAccount && <span className="text-[color:var(--color-medium-gray)]">(Google-managed)</span>}
            </label>
            <input
              name="email"
              type="email"
              value={values.email}
              onChange={(e) => setValues({ ...values, email: e.target.value })}
              className={`w-full rounded-lg border p-2.5 min-h-[44px]
                         ${isGoogleAccount ? 'bg-gray-100 cursor-not-allowed' : ''}
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]`}
              readOnly={isGoogleAccount}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'err-email' : undefined}
            />
            {errors.email && (
              <p id="err-email" className="mt-1 text-xs text-red-600">{errors.email}</p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Phone
            </label>
            <input
              name="phone"
              value={values.phone}
              onChange={(e) => setValues({ ...values, phone: e.target.value })}
              className="w-full rounded-lg border p-2.5 min-h-[44px]
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]"
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? 'err-phone' : undefined}
            />
            {errors.phone && (
              <p id="err-phone" className="mt-1 text-xs text-red-600">{errors.phone}</p>
            )}
          </div>

          {/* School */}
          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              School
            </label>
            <input
              name="school"
              value={values.school}
              onChange={(e) => setValues({ ...values, school: e.target.value })}
              className="w-full rounded-lg border p-2.5 min-h-[44px]
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]"
            />
          </div>

          {/* Department */}
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Department
            </label>
            <input
              name="department"
              value={values.department}
              onChange={(e) => setValues({ ...values, department: e.target.value })}
              className="w-full rounded-lg border p-2.5 min-h-[44px]
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-medium
                       bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                       hover:bg-[color:var(--color-medium-blue)]
                       disabled:opacity-60
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
            aria-busy={saving}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-medium
                       border border-[color:var(--color-steel-blue)]
                       text-[color:var(--color-royal-blue)]
                       hover:bg-[color:var(--color-light-blue)]
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
