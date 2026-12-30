// Each role has one field of its own.
export const ROLE_FIELDS = { student: 'major', staff: 'adminRole', teacher: 'speciality' };
export const LABELS = { major: 'Major', adminRole: 'Role in the administration', speciality: 'Speciality' };

// Something, then @, then something with a dot in it, and no spaces.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Anything that isn't text counts as empty.
const clean = (value) => (typeof value === 'string' ? value.trim() : '');
export const hasLength = (text, min, max) => text.length >= min && text.length <= max;

// Checks what someone sent to sign up. Answers { error } for the first wrong value,
// or { person } with only the fields we know, ready to save.
export function checkSignUp(data) {
  const { role, password } = data ?? {};
  if (!Object.keys(ROLE_FIELDS).includes(role)) return { error: 'Role must be student, staff or teacher' };

  const name = clean(data.name);
  if (!hasLength(name, 1, 100)) return { error: 'Name must have 1 to 100 characters' };

  const field = ROLE_FIELDS[role];
  const fieldValue = clean(data[field]);
  if (!hasLength(fieldValue, 1, 100)) return { error: `${LABELS[field]} must have 1 to 100 characters` };

  const email = clean(data.email).toLowerCase();
  if (email.length > 200) return { error: 'Email must have 200 characters at most' };
  if (!EMAIL.test(email)) return { error: 'Email is not valid' };

  if (typeof password !== 'string' || !hasLength(password, 8, 72)) {
    return { error: 'Password must have 8 to 72 characters' };
  }

  return { person: { email, password, name, role, [field]: fieldValue } };
}