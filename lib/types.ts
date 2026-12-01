export interface UserProfile {
  id: string
  email: string
  full_name: string | null
  role: string | null
  department: string | null
  is_admin: boolean
  can_access_intranet: boolean
  last_login: string
  created_at: string
}

export const AUTH_TIMEOUT_MS = 10_000
