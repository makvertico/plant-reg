// ── Geographic hierarchy ────────────────────────────────────────────────────

export interface District {
  district_id: number
  district_name_en: string
  district_short_name_en?: string
  lgd_code?: string
}

export interface Block {
  block_id: number
  block_name_en: string
  district_id: number
  lgd_code?: string
}

export interface Panchayat {
  panchayat_id: number
  panchayat_name_en: string
  block_id: number
  lgd_code?: string
  villagelist: Village[]
}

export interface Village {
  villageId: number
  villageNameEnglish: string
  villageNameLocal?: string
  panchayat_id?: number
  panchayat_name_en?: string
  lgdCode?: string
}

// ── SHG ────────────────────────────────────────────────────────────────────

export interface SHG {
  shg_code: string
  shg_name: string
  village_id?: string
  panchayat_id?: string
  block_id?: string
  district_id?: string
  formation_date?: string
  [key: string]: unknown
}

export interface Member {
  member_code: string
  member_name: string
  gender?: string
  social_category?: string
  [key: string]: unknown
}

// ── Registration wizard state ───────────────────────────────────────────────

export interface LocationSelection {
  district: District | null
  block: Block | null
  panchayat: Panchayat | null
  village: Village | null
}

export interface SHGSelection {
  shg: SHG | null
}

export interface MemberSelection {
  member: Member | null
}

export interface RegistrationFormState {
  location: LocationSelection
  shg: SHGSelection
  member: MemberSelection
  plantCount: number
}

export const EMPTY_FORM: RegistrationFormState = {
  location: { district: null, block: null, panchayat: null, village: null },
  shg: { shg: null },
  member: { member: null },
  plantCount: 0,
}

// ── API types ──────────────────────────────────────────────────────────────

export interface APIResponse<T = unknown> {
  success: boolean
  message: string
  data: T
}

export interface RegistrationSubmitPayload {
  state_id: string
  state_short: string
  district_id: string
  district_name: string
  block_id: string
  block_name: string
  panchayat_id?: string
  panchayat_name?: string
  village_id?: string
  village_name?: string
  shg_code: string
  shg_name: string
  member_code: string
  member_name: string
  gender?: string
  social_category?: string
  plant_count: number
}

export interface RegistrationResult {
  ref_number: string
  submitted_at?: string
}
