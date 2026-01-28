
export interface UserPayload {
  email: string;
  exp: number;
}

// Simulating a JWT: [header].[payload].[signature]
// In this frontend-only env, we base64 encode for simulation purposes.
export const generateToken = (email: string): string => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ 
    email, 
    exp: Date.now() + 1000 * 60 * 60 * 24 // 24 hours 
  }));
  const signature = btoa("finance_pro_secret_simulation");
  return `${header}.${payload}.${signature}`;
};

export const verifyToken = (token: string): UserPayload | null => {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1])) as UserPayload;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
};
