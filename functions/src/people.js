// Who is in the field. A rep always is; an admin is too when they have a patch (localities or zones), so a manager
// who also visits clinics can be planned, assigned and tracked like any rep. Switched-off users never are.
export const isAdminRole = (r) => String(r?.role || '').trim().toLowerCase() === 'admin';
export const hasPatch = (r) => (Array.isArray(r?.localities) && r.localities.length > 0) || (Array.isArray(r?.zones) && r.zones.length > 0);
export const isField = (r) => !!r && r.active !== false && (!isAdminRole(r) || hasPatch(r));
