import { LABELS, ROLE_FIELDS, hasLength } from './sign-up.js';

// Checks what someone wants to change in their own profile. Answers { error } for the first problem,
// or { changes } with the new values, ready to save.
export function checkChanges(role, data) {
  const field = ROLE_FIELDS[role];
  const allowed = {
    name: { label: 'Name', min: 1, max: 100 },
    [field]: { label: LABELS[field], min: 1, max: 100 },
    bio: { label: 'Bio', min: 0, max: 500 },
  };

  const keys = Object.keys(data ?? {});
  if (!keys.length || keys.some((key) => !Object.hasOwn(allowed, key))) {
    return { error: `You can only change: ${Object.keys(allowed).join(', ')}` };
  }

  const changes = {};
  for (const key of keys) {
    const { label, min, max } = allowed[key];
    const value = typeof data[key] === 'string' ? data[key].trim() : null;
    if (value === null || !hasLength(value, min, max)) return { error: `${label} must have ${min} to ${max} characters` };
    changes[key] = value;
  }
  return { changes };
}