export type ServiceSector = "public" | "private";
export type SectorFilter = "all" | "public" | "private";
export type PriorityLevel = "Critical" | "Urgent" | "High" | "Medium" | "Low";
export type TicketStatus =
  | "Reported"
  | "Contact Resolved"
  | "Dispatched"
  | "Assigned"
  | "In Progress"
  | "Resolved"
  | "Verified"
  | "Escalated";

export interface TicketLocation {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  lat: number;
  lng: number;
}

export interface PhoneEntry {
  label: string;
  number: string;
}

export interface VenueContact {
  official_phone: string | null;
  additional_phones?: PhoneEntry[];
  official_email: string | null;
  website_uri: string | null;
  contact_source: string;
  secondary_emails?: string[];
  ward_name?: string | null;
}

export interface DispatchInfo {
  email_dispatched: boolean;
  dispatch_timestamp: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline?: string | null;
  mailto_link?: string | null;
  tel_link?: string | null;
  dispatch_count?: number;
}

export interface DuplicateCluster {
  is_merged: boolean;
  merged_report_count: number;
  master_ticket_id: string;
}

export interface EcoImpact {
  resource_type: "water" | "electricity" | "none";
  estimated_waste_per_hour: number;
  unit: string;
  total_saved_estimate: number;
}

export interface SlaInfo {
  deadline_iso: string;
  is_breached: boolean;
  escalation_level: number;
}

export interface TimelineEvent {
  stage: string;
  timestamp: string;
  actor: string;
  note: string;
}

export interface Ticket {
  ticket_id: string;
  service_sector: ServiceSector;
  venue_type: string;
  title: string;
  description: string;
  category: string;
  assigned_authority: string;
  priority: PriorityLevel;
  priority_score: number;
  status: TicketStatus;
  location: TicketLocation;
  venue_contact: VenueContact;
  dispatch: DispatchInfo;
  duplicate_cluster: DuplicateCluster;
  eco_impact: EcoImpact;
  sla: SlaInfo;
  photo_url?: string | null;
  proof_photo_url?: string | null;
  voice_transcript?: string | null;
  reporter_email?: string | null;
  ai_analysis?: Record<string, unknown> | null;
  timeline: TimelineEvent[];
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface AnalyticsKpis {
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  duplicates_merged: number;
  total_reports_received: number;
  water_saved_liters: number;
  power_saved_kwh: number;
  active_waste_water_per_hour: number;
  active_waste_power_per_hour: number;
  official_dispatches_count: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
}

export interface SectorMetrics {
  sector: ServiceSector;
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
  water_saved_liters: number;
  power_saved_kwh: number;
}

export interface RecurringFaultItem {
  category: string;
  count: number;
  public_count: number;
  private_count: number;
  avg_priority_score: number;
}

export interface DepartmentScorecardItem {
  authority: string;
  service_sector: ServiceSector;
  total_tickets: number;
  resolved_tickets: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
}

export interface HotspotPin {
  ticket_id: string;
  title: string;
  venue_name: string;
  service_sector: ServiceSector;
  category: string;
  priority: PriorityLevel;
  priority_score: number;
  status: TicketStatus;
  lat: number;
  lng: number;
  merged_report_count: number;
}

export interface EcoTimelinePoint {
  date: string;
  water_saved_liters: number;
  power_saved_kwh: number;
}

export interface AnalyticsResponse {
  sector_filter: string;
  kpis: AnalyticsKpis;
  sector_breakdown: SectorMetrics[];
  recurring_faults: RecurringFaultItem[];
  department_scorecard: DepartmentScorecardItem[];
  hotspots: HotspotPin[];
  eco_timeline: EcoTimelinePoint[];
}

export interface NotificationItem {
  id: string;
  ticket_id: string;
  service_sector: ServiceSector;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
}

export interface PlaceCandidate {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  primary_type: string;
  service_sector: ServiceSector;
  venue_type: string;
  lat: number;
  lng: number;
  official_phone?: string | null;
  official_email?: string | null;
  website_uri?: string | null;
}

export interface PlaceResolveResponse {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  primary_type: string;
  service_sector: ServiceSector;
  venue_type: string;
  lat: number;
  lng: number;
  venue_contact: VenueContact;
  assigned_authority: string;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
  from_cache: boolean;
  maps_api_active?: boolean;
  maps_error?: string | null;
  candidates: PlaceCandidate[];
}

export interface BackendHealthInfo {
  ok: boolean;
  google_maps_configured: boolean;
  gemini_configured: boolean;
}

export interface GeolocateResult {
  lat: number;
  lng: number;
  accuracy_meters?: number | null;
  source: string;
  city?: string | null;
}

export interface DispatchRecord {
  dispatch_id: string;
  ticket_id: string;
  channel: string;
  delivery_status: string;
  recipient_email?: string | null;
  recipient_phone?: string | null;
  sender_email?: string | null;
  attachment_name?: string | null;
  has_attachment?: boolean;
  subject: string;
  body_text: string;
  mailto_link: string;
  tel_link?: string | null;
  whatsapp_link?: string | null;
  evidence_pack_pdf_url?: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
  timestamp: string;
}

export interface AuthSession {
  token: string;
  email: string;
  name: string;
  role: string;
  smtp_host?: string | null;
  smtp_port: number;
  has_smtp_credentials: boolean;
  created_at: string;
}

export interface LoginPayload {
  email: string;
  name?: string;
  role?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_password?: string;
  smtp_use_tls?: boolean;
}

export interface EmailDraftResponse {
  ticket_id: string;
  subject: string;
  body_text: string;
  recipient_email?: string | null;
  sender_email?: string | null;
  sender_name?: string | null;
  attachment_name?: string | null;
  attachment_url?: string | null;
  has_attachment: boolean;
  draft_mode: string;
  mailto_link: string;
}

export interface BoundingBoxDetection {
  box_2d: number[];
  label: string;
  confidence: number;
}

export interface AITriageResult {
  service_sector: ServiceSector;
  venue_type: string;
  category: string;
  title: string;
  summary: string;
  priority: PriorityLevel;
  priority_score: number;
  safety_risk: string;
  assigned_authority: string;
  resource_type: "water" | "electricity" | "none";
  estimated_waste_per_hour: number;
  eco_unit: string;
  voice_transcript?: string | null;
  bounding_boxes: BoundingBoxDetection[];
  confidence: number;
  triage_mode: string;
}

export interface DispatchLinks {
  mailto_link: string;
  tel_link?: string | null;
  whatsapp_link?: string | null;
  evidence_pack_pdf_url?: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
}

export interface IssueCreateResponse {
  ticket: Ticket;
  is_duplicate_merged: boolean;
  merge_reason?: string | null;
  ai_triage: AITriageResult;
  dispatch_links: DispatchLinks;
}

export interface TicketDetailResponse {
  ticket: Ticket;
  dispatches: DispatchRecord[];
  reports: Record<string, unknown>[];
}

const rawApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim();
const normalizedApiBase =
  rawApiBase && !/^https?:\/\//i.test(rawApiBase)
    ? `https://${rawApiBase}`
    : rawApiBase;

export const API_BASE_URL = (
  normalizedApiBase || "http://localhost:8000"
).replace(/\/$/, "");

async function apiRequest(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const isNetwork =
      err instanceof TypeError ||
      (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message));
    if (isNetwork) {
      throw new Error(
        `Cannot reach server (${API_BASE_URL}). Check that the backend is running, or wait 20–30s if Render free tier is waking up.`
      );
    }
    throw err instanceof Error ? err : new Error("Network request failed.");
  }
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchBackendHealth(): Promise<BackendHealthInfo> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, google_maps_configured: false, gemini_configured: false };
    }
    const data = await res.json();
    return {
      ok: true,
      google_maps_configured: Boolean(data.google_maps_configured),
      gemini_configured: Boolean(data.gemini_configured),
    };
  } catch {
    return { ok: false, google_maps_configured: false, gemini_configured: false };
  }
}

export async function geolocateCurrentDevice(): Promise<GeolocateResult> {
  const res = await apiRequest(`${API_BASE_URL}/api/places/geolocate`, {
    method: "POST",
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({
      detail: "Unable to determine your location automatically.",
    }));
    throw new Error(
      err.detail || "Unable to determine your location automatically."
    );
  }
  return res.json();
}

export function buildMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

export interface ApiResult<T> {
  data: T;
  isLive: boolean;
}

function emptySectorMetrics(sector: ServiceSector): SectorMetrics {
  return {
    sector,
    total_tickets: 0,
    open_tickets: 0,
    resolved_tickets: 0,
    sla_on_time_percent: 100,
    avg_resolution_hours: 0,
    water_saved_liters: 0,
    power_saved_kwh: 0,
  };
}

function emptyAnalytics(sector: SectorFilter): AnalyticsResponse {
  return {
    sector_filter: sector,
    kpis: {
      total_tickets: 0,
      open_tickets: 0,
      resolved_tickets: 0,
      duplicates_merged: 0,
      total_reports_received: 0,
      water_saved_liters: 0,
      power_saved_kwh: 0,
      active_waste_water_per_hour: 0,
      active_waste_power_per_hour: 0,
      official_dispatches_count: 0,
      sla_on_time_percent: 100,
      avg_resolution_hours: 0,
    },
    sector_breakdown: [
      emptySectorMetrics("public"),
      emptySectorMetrics("private"),
    ],
    recurring_faults: [],
    department_scorecard: [],
    hotspots: [],
    eco_timeline: [],
  };
}

export async function fetchTickets(params: {
  sector?: SectorFilter;
  status?: string;
  category?: string;
  priority?: string;
  search?: string;
  reporter_email?: string;
  mine?: boolean;
}): Promise<ApiResult<{ tickets: Ticket[]; total: number; sector: string }>> {
  const qs = new URLSearchParams();
  if (params.sector) qs.set("sector", params.sector);
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.category && params.category !== "all") qs.set("category", params.category);
  if (params.priority && params.priority !== "all") qs.set("priority", params.priority);
  if (params.search) qs.set("search", params.search);
  if (params.reporter_email) qs.set("reporter_email", params.reporter_email);
  if (params.mine) qs.set("mine", "true");

  try {
    const res = await fetch(`${API_BASE_URL}/api/tickets?${qs.toString()}`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { data, isLive: true };
  } catch {
    return {
      data: { tickets: [], total: 0, sector: params.sector || "all" },
      isLive: false,
    };
  }
}

export async function fetchAnalytics(
  sector: SectorFilter = "all"
): Promise<ApiResult<AnalyticsResponse>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/analytics?sector=${sector}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    return { data: emptyAnalytics(sector), isLive: false };
  }
}

export async function fetchNotifications(
  unreadOnly = false
): Promise<ApiResult<NotificationListResponse>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/notifications?unread_only=${unreadOnly}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    return {
      data: {
        notifications: [],
        unread_count: 0,
      },
      isLive: false,
    };
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/notifications/${id}/read`, { method: "PATCH" });
  } catch {
    // Backend unavailable
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/notifications/read-all`, { method: "POST" });
  } catch {
    // Backend unavailable
  }
}

export async function resolvePlace(params: {
  query?: string;
  lat?: number;
  lng?: number;
  place_id?: string;
  bypass_cache?: boolean;
}): Promise<ApiResult<PlaceResolveResponse>> {
  const qs = new URLSearchParams();
  if (params.query) qs.set("query", params.query);
  if (params.lat !== undefined) qs.set("lat", String(params.lat));
  if (params.lng !== undefined) qs.set("lng", String(params.lng));
  if (params.place_id) qs.set("place_id", params.place_id);
  if (params.bypass_cache) qs.set("bypass_cache", "true");

  const res = await apiRequest(
    `${API_BASE_URL}/api/places/resolve?${qs.toString()}`,
    { cache: "no-store" }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Place lookup failed (${res.status})` }));
    throw new Error(err.detail || `Place lookup failed (${res.status})`);
  }
  return { data: await res.json(), isLive: true };
}

const AUTH_TOKEN_KEY = "ecoresolve-auth-token";

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredAuthToken();
  return {
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function loginUser(payload: LoginPayload): Promise<AuthSession> {
  const res = await apiRequest(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Sign in failed. Please check your email.");
  }
  const session: AuthSession = await res.json();
  setStoredAuthToken(session.token);
  return session;
}

export async function fetchCurrentUser(): Promise<AuthSession | null> {
  const token = getStoredAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 401) setStoredAuthToken(null);
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  const token = getStoredAuthToken();
  setStoredAuthToken(null);
  if (!token) return;
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Graceful no-op offline
  }
}

export async function attachTicketPhoto(
  ticketId: string,
  file: File
): Promise<Ticket> {
  const form = new FormData();
  form.append("photo", file);
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/attach-photo`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
  return res.json();
}

export async function draftComplaintEmail(
  ticketId: string,
  payload?: { tone?: "formal" | "urgent" | "follow_up"; custom_note?: string; attach_photo?: boolean }
): Promise<EmailDraftResponse> {
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/draft-email`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload || { tone: "formal", attach_photo: true }),
  });
  if (!res.ok) throw new Error(`Could not write email draft (${res.status})`);
  return res.json();
}

export async function submitIssue(
  payload: FormData | Record<string, unknown>
): Promise<IssueCreateResponse> {
  const isForm = typeof FormData !== "undefined" && payload instanceof FormData;
  const res = await apiRequest(`${API_BASE_URL}/api/issues`, {
    method: "POST",
    headers: isForm ? authHeaders() : authHeaders({ "Content-Type": "application/json" }),
    body: isForm ? payload : JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Issue submission failed (${res.status})`);
  }
  return res.json();
}

export async function fetchTicketDetail(
  ticketId: string
): Promise<ApiResult<TicketDetailResponse>> {
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Ticket ${ticketId} not found`);
  }
  return { data: await res.json(), isLive: true };
}

export async function dispatchTicket(
  ticketId: string,
  payload: {
    channel: "email" | "whatsapp" | "call" | "escalate" | "all";
    custom_message?: string;
    custom_subject?: string;
    custom_body?: string;
    recipient_email?: string;
    recipient_phone?: string;
    attach_photo?: boolean;
    attach_pdf?: boolean;
    sender_email?: string;
    sender_name?: string;
  }
): Promise<DispatchRecord> {
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/dispatch`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Dispatch failed (${res.status})` }));
    throw new Error(err.detail || `Dispatch failed (${res.status})`);
  }
  return res.json();
}

export async function updateTicketStatus(
  ticketId: string,
  payload: FormData | { status: TicketStatus; note?: string; actor?: string; proof_photo_url?: string }
): Promise<Ticket> {
  const isForm = typeof FormData !== "undefined" && payload instanceof FormData;
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/status`, {
    method: "PATCH",
    headers: isForm ? authHeaders() : authHeaders({ "Content-Type": "application/json" }),
    body: isForm ? payload : JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Status update failed (${res.status})` }));
    throw new Error(err.detail || `Status update failed (${res.status})`);
  }
  return res.json();
}

export interface ClaimVenuePayload {
  place_id?: string;
  venue_name: string;
  venue_type: string;
  formatted_address?: string;
  owner_name: string;
  owner_email: string;
  owner_phone?: string;
  private_window_hours?: number;
}

export interface ClaimedVenueEntry {
  place_id: string;
  venue_name: string;
  venue_type: string;
  formatted_address: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  private_window_hours: number;
  verified_badge: boolean;
  claimed_at: string;
  open_private_tickets: number;
  resolved_before_escalation: number;
  shield_tickets: Ticket[];
}

export interface VenueShieldResponse {
  claimed_venues: ClaimedVenueEntry[];
  unclaimed_private_tickets: Ticket[];
  total_protected_venues: number;
  total_prevented_escalations: number;
}

export async function fetchVenueShield(): Promise<{
  data: VenueShieldResponse;
  isLive: boolean;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/venues/shield`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Backend unavailable");
    return { data: await res.json(), isLive: true };
  } catch {
    return {
      data: {
        claimed_venues: [],
        unclaimed_private_tickets: [],
        total_protected_venues: 0,
        total_prevented_escalations: 0,
      },
      isLive: false,
    };
  }
}

export async function claimVenue(
  payload: ClaimVenuePayload
): Promise<ClaimedVenueEntry> {
  const res = await apiRequest(`${API_BASE_URL}/api/venues/claim`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to claim venue" }));
    throw new Error(err.detail || `Failed to claim venue (${res.status})`);
  }
  return res.json();
}

export function getNaacAuditPdfUrl(sector: SectorFilter = "all"): string {
  return `${API_BASE_URL}/api/reports/naac-green-audit.pdf?sector=${encodeURIComponent(sector)}`;
}

export async function downloadNaacAuditPdf(sector: SectorFilter = "all"): Promise<void> {
  const res = await fetch(getNaacAuditPdfUrl(sector), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not generate NAAC Green Audit PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ecoresolve-naac-green-audit-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface PgDirectoryEntry {
  id: string;
  pg_name: string;
  address: string;
  area: string;
  owner_name: string;
  primary_phone: string | null;
  additional_phones: PhoneEntry[];
  owner_email: string | null;
  website_or_blog_url: string | null;
  google_maps_url: string | null;
  verified_by_owner: boolean;
  created_by?: string | null;
  created_at: string;
}

export interface PgCreatePayload {
  pg_name: string;
  address: string;
  area?: string;
  owner_name?: string;
  primary_phone?: string;
  additional_phones?: PhoneEntry[];
  owner_email?: string;
  website_or_blog_url?: string;
  google_maps_url?: string;
  verified_by_owner?: boolean;
}

export interface ExtractContactResponse {
  url: string;
  pg_name_hint?: string | null;
  emails: string[];
  phones: PhoneEntry[];
  whatsapp_links: string[];
  address_hint?: string | null;
  source_status: string;
}

export async function fetchPgs(q?: string): Promise<ApiResult<{ pgs: PgDirectoryEntry[]; total: number }>> {
  const qs = new URLSearchParams();
  if (q && q.trim()) qs.set("q", q.trim());
  try {
    const res = await fetch(`${API_BASE_URL}/api/pgs?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    return { data: { pgs: [], total: 0 }, isLive: false };
  }
}

export async function createPg(payload: PgCreatePayload): Promise<PgDirectoryEntry> {
  const res = await apiRequest(`${API_BASE_URL}/api/pgs`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Could not save PG entry" }));
    throw new Error(err.detail || `Could not save PG entry (${res.status})`);
  }
  return res.json();
}

export async function extractPgContacts(url: string): Promise<ExtractContactResponse> {
  const res = await apiRequest(`${API_BASE_URL}/api/pgs/extract-contact`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    throw new Error(`Could not scan link (${res.status})`);
  }
  return res.json();
}

export function getEvidencePackPdfUrl(ticketId: string): string {
  return `${API_BASE_URL}/api/tickets/${encodeURIComponent(ticketId)}/evidence-pack.pdf`;
}

export async function downloadEvidencePackPdf(ticketId: string): Promise<void> {
  const res = await fetch(getEvidencePackPdfUrl(ticketId), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not generate Evidence Pack PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${ticketId.toLowerCase()}-evidence-pack.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function syncSupabaseProfile(payload: {
  id?: string;
  email: string;
  full_name?: string;
  role?: string;
  phone?: string;
}): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/auth/profile`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking sync if backend is offline
  }
}
